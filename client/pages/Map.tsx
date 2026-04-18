import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/services/auth.context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/i18n';
import {
  MapPin,
  Navigation,
  Phone,
  LocateFixed,
  Loader2,
  ChevronDown,
  ChevronUp,
  Building2,
  Stethoscope,
  Clock3,
  Globe,
  Mail,
} from 'lucide-react';
import L, { LatLngTuple } from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

type WorkerLocationSource = 'gps' | 'profile' | 'fallback';
type HospitalDataSource = 'openstreetmap' | 'fallback';
type CareFacilityType = 'Hospital' | 'Clinic' | 'Doctor' | 'Dispensary' | 'Pharmacy' | 'Health Center';

type Hospital = {
  id: string;
  name: string;
  facilityType: CareFacilityType;
  latitude: number;
  longitude: number;
  contactNumber: string;
  address: string;
  specialties: string[];
  emergencyService: string;
  operatorName: string;
  openingHours: string;
  website: string;
  email: string;
  postalCode: string;
  distanceKm: number;
  rating: number | null;
  userRatingsTotal: number;
  mapsUrl: string;
  source: HospitalDataSource;
};

type OverpassElement = {
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

const INDIA_CENTER: LatLngTuple = [20.5937, 78.9629];
const OVERPASS_API_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
] as const;
const SEARCH_RADIUS_CANDIDATES_METERS = [18000, 12000, 8000] as const;
const OVERPASS_REQUEST_TIMEOUT_MS = 12000;

const workerMarkerIcon = L.divIcon({
  className: 'rhim-map-marker-wrapper',
  html: '<div class="rhim-map-marker rhim-map-marker--worker"><span>U</span></div>',
  iconSize: [34, 40],
  iconAnchor: [17, 40],
  popupAnchor: [0, -38],
});

const hospitalMarkerIcon = L.divIcon({
  className: 'rhim-map-marker-wrapper',
  html: '<div class="rhim-map-marker rhim-map-marker--hospital"><span>H</span></div>',
  iconSize: [34, 40],
  iconAnchor: [17, 40],
  popupAnchor: [0, -38],
});

const selectedHospitalMarkerIcon = L.divIcon({
  className: 'rhim-map-marker-wrapper',
  html: '<div class="rhim-map-marker rhim-map-marker--selected"><span>H</span></div>',
  iconSize: [38, 44],
  iconAnchor: [19, 44],
  popupAnchor: [0, -42],
});

function parseCoordinate(value: string | number | null | undefined): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

function haversineDistanceKm(startLat: number, startLon: number, endLat: number, endLon: number): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;

  const dLat = toRadians(endLat - startLat);
  const dLon = toRadians(endLon - startLon);
  const lat1 = toRadians(startLat);
  const lat2 = toRadians(endLat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }

  return `${distanceKm.toFixed(1)} km`;
}

function sanitizePhone(contactNumber: string): string {
  return contactNumber.replace(/[^\d+]/g, '');
}

function normalizeAddress(tags: Record<string, string>): string {
  const firstLine = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');

  const secondLine = [
    tags['addr:suburb'],
    tags['addr:city'] || tags.city || tags.town || tags.village,
    tags['addr:district'] || tags.district,
    tags['addr:state'],
    tags['addr:postcode'],
  ]
    .filter(Boolean)
    .join(', ');

  const parts = [
    firstLine,
    secondLine,
    tags['addr:full'],
    tags.address,
    tags['contact:address'],
  ].filter(Boolean);

  return parts[0] || 'Address not available';
}

function splitTagList(value?: string): string[] {
  if (!value) return [];

  return value
    .split(/[;,|/]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeSpecialtyLabel(value: string): string {
  const cleaned = value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned
    .split(' ')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function extractHospitalSpecialties(tags: Record<string, string>): string[] {
  const candidates = [
    tags['healthcare:speciality'],
    tags['healthcare:specialty'],
    tags.speciality,
    tags.specialty,
    tags['medical_specialty'],
    tags['service:speciality'],
    tags['healthcare:department'],
    tags.department,
    tags.departments,
  ];

  const parsed = candidates
    .flatMap((value) => splitTagList(value))
    .map((specialty) => normalizeSpecialtyLabel(specialty));

  if (tags.emergency === 'yes') {
    parsed.push('Emergency');
  }

  return Array.from(new Set(parsed)).slice(0, 8);
}

function detectFacilityType(tags: Record<string, string>, name: string): CareFacilityType {
  const amenity = (tags.amenity || '').toLowerCase();
  const healthcare = (tags.healthcare || '').toLowerCase();
  const loweredName = name.toLowerCase();

  if (amenity === 'hospital' || healthcare === 'hospital') return 'Hospital';
  if (healthcare === 'dispensary' || loweredName.includes('dispensary')) return 'Dispensary';
  if (amenity === 'pharmacy') return 'Pharmacy';
  if (amenity === 'doctors' || healthcare === 'doctor') return 'Doctor';
  if (amenity === 'clinic' || healthcare === 'clinic') return 'Clinic';

  if (loweredName.includes('health centre') || loweredName.includes('health center') || loweredName.includes('chc')) {
    return 'Health Center';
  }

  return 'Clinic';
}

function createFallbackHospitals(center: LatLngTuple): Hospital[] {
  const [lat, lon] = center;
  const seeds = [
    {
      id: 'fallback-1',
      name: 'Government District Hospital',
      facilityType: 'Hospital' as const,
      latitude: lat + 0.022,
      longitude: lon + 0.017,
      contactNumber: '+91 108',
      address: 'District Health Campus, Main Road',
      specialties: ['General Medicine', 'Emergency', 'Obstetrics'],
      emergencyService: 'Available',
      operatorName: 'District Health Department',
      openingHours: '24/7',
      website: 'Not available',
      email: 'Not available',
      postalCode: 'Not listed',
      rating: null,
      userRatingsTotal: 0,
      mapsUrl: `https://www.openstreetmap.org/?mlat=${lat + 0.022}&mlon=${lon + 0.017}#map=16/${lat + 0.022}/${lon + 0.017}`,
      source: 'fallback' as const,
    },
    {
      id: 'fallback-2',
      name: 'Civil Hospital and Referral Centre',
      facilityType: 'Hospital' as const,
      latitude: lat - 0.018,
      longitude: lon + 0.012,
      contactNumber: '+91 104',
      address: 'Civil Lines, Block Office Road',
      specialties: ['Internal Medicine', 'Pediatrics'],
      emergencyService: 'Check with hospital',
      operatorName: 'Public Health Services',
      openingHours: '24/7',
      website: 'Not available',
      email: 'Not available',
      postalCode: 'Not listed',
      rating: null,
      userRatingsTotal: 0,
      mapsUrl: `https://www.openstreetmap.org/?mlat=${lat - 0.018}&mlon=${lon + 0.012}#map=16/${lat - 0.018}/${lon + 0.012}`,
      source: 'fallback' as const,
    },
    {
      id: 'fallback-3',
      name: 'Community Health Centre',
      facilityType: 'Health Center' as const,
      latitude: lat + 0.011,
      longitude: lon - 0.02,
      contactNumber: 'Not available',
      address: 'Primary Care Hub, Village Junction',
      specialties: ['Primary Care', 'Maternal Health'],
      emergencyService: 'Check with hospital',
      operatorName: 'Community Health Programme',
      openingHours: '08:00-18:00 (verify)',
      website: 'Not available',
      email: 'Not available',
      postalCode: 'Not listed',
      rating: null,
      userRatingsTotal: 0,
      mapsUrl: `https://www.openstreetmap.org/?mlat=${lat + 0.011}&mlon=${lon - 0.02}#map=16/${lat + 0.011}/${lon - 0.02}`,
      source: 'fallback' as const,
    },
  ];

  return seeds
    .map((hospital) => ({
      ...hospital,
      distanceKm: haversineDistanceKm(lat, lon, hospital.latitude, hospital.longitude),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

async function getBrowserCoordinates(): Promise<LatLngTuple> {
  if (!navigator.geolocation) {
    throw new Error('Geolocation is unavailable in this browser.');
  }

  return new Promise<LatLngTuple>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve([position.coords.latitude, position.coords.longitude]),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60_000 }
    );
  });
}

async function geocodeProfileLocation(region?: string, state?: string): Promise<LatLngTuple | null> {
  const query = [region, state].filter(Boolean).join(', ').trim();
  if (!query) return null;

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as Array<{ lat: string; lon: string }>;
  const first = payload[0];
  if (!first) return null;

  const latitude = parseCoordinate(first.lat);
  const longitude = parseCoordinate(first.lon);
  if (latitude === null || longitude === null) return null;

  return [latitude, longitude];
}

function buildOverpassQuery(lat: number, lon: number, radiusMeters: number): string {
  return `
[out:json][timeout:20];
(
  nwr["amenity"~"^(hospital|doctors|clinic|pharmacy)$"](around:${radiusMeters},${lat},${lon});
  nwr["healthcare"~"^(hospital|doctor|clinic|dispensary)$"](around:${radiusMeters},${lat},${lon});
);
out center tags;
`;
}

async function fetchOverpassPayload(query: string): Promise<{ elements?: OverpassElement[] }> {
  for (const endpoint of OVERPASS_API_MIRRORS) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), OVERPASS_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        body: query,
        headers: {
          'Content-Type': 'text/plain;charset=UTF-8',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return (await response.json()) as { elements?: OverpassElement[] };
    } catch (error) {
      const reason = getErrorMessage(error, 'request failed');
      console.warn('[Map] Overpass mirror failed', { endpoint, reason });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new Error('OpenStreetMap Overpass servers are busy right now. Please retry in a few moments.');
}

function mapOverpassElementsToHospitals(elements: OverpassElement[], center: LatLngTuple): Hospital[] {
  const [originLat, originLon] = center;
  const seen = new Set<string>();

  return elements
    .map((element): Hospital | null => {
      const latitude = element.lat ?? element.center?.lat;
      const longitude = element.lon ?? element.center?.lon;
      const tags = element.tags || {};
      const name = tags.name || tags['name:en'] || tags.operator || 'Government Hospital';

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return null;
      }

      const dedupeKey = `${name}-${latitude?.toFixed(5)}-${longitude?.toFixed(5)}`;
      if (seen.has(dedupeKey)) {
        return null;
      }
      seen.add(dedupeKey);

      return {
        id: `hospital-${element.id}`,
        name,
        facilityType: detectFacilityType(tags, name),
        latitude: latitude as number,
        longitude: longitude as number,
        contactNumber: tags.phone || tags['contact:phone'] || tags['phone:mobile'] || 'Not available',
        address: normalizeAddress(tags),
        specialties: extractHospitalSpecialties(tags),
        emergencyService: tags.emergency === 'yes' ? 'Available' : tags.emergency === 'no' ? 'Not listed' : 'Check with hospital',
        operatorName: tags.operator || tags['operator:name'] || tags.network || 'Not listed',
        openingHours: tags.opening_hours || tags['service_times'] || 'Not listed',
        website: tags.website || tags['contact:website'] || 'Not available',
        email: tags.email || tags['contact:email'] || 'Not available',
        postalCode: tags['addr:postcode'] || 'Not listed',
        distanceKm: haversineDistanceKm(originLat, originLon, latitude as number, longitude as number),
        rating: null,
        userRatingsTotal: 0,
        mapsUrl: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`,
        source: 'openstreetmap',
      };
    })
    .filter((hospital): hospital is Hospital => Boolean(hospital));
}

async function fetchNearbyHospitalsFromOsm(center: LatLngTuple): Promise<Hospital[]> {
  const [lat, lon] = center;
  let lastError: unknown = null;

  for (const radiusMeters of SEARCH_RADIUS_CANDIDATES_METERS) {
    try {
      const query = buildOverpassQuery(lat, lon, radiusMeters);
      const payload = await fetchOverpassPayload(query);
      const hospitalsForRadius = mapOverpassElementsToHospitals(payload.elements || [], center)
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 20);

      if (hospitalsForRadius.length > 0) {
        return hospitalsForRadius;
      }

      lastError = new Error(`OpenStreetMap returned no care facilities within ${Math.round(radiusMeters / 1000)} km.`);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('Unable to fetch nearby care facilities from OpenStreetMap.');
}

function RecenterMap({ center }: { center: LatLngTuple }) {
  const map = useMap();

  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: true });
  }, [center, map]);

  return null;
}

type HospitalListProps = {
  hospitals: Hospital[];
  selectedHospitalId: string | null;
  onSelectHospital: (hospitalId: string) => void;
  onCallHospital: (hospital: Hospital) => void;
};

function HospitalList({ hospitals, selectedHospitalId, onSelectHospital, onCallHospital }: HospitalListProps) {
  const { t } = useI18n();
  if (hospitals.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#D8E4DD] bg-[#FAFCFA] p-4 text-sm text-[#5C6963]">
        {t('Nearby doctors, clinics, dispensaries, and hospitals will appear here after location is resolved.')}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {hospitals.map((hospital) => {
        const isSelected = hospital.id === selectedHospitalId;
        return (
          <article
            key={hospital.id}
            onClick={() => onSelectHospital(hospital.id)}
            className={`cursor-pointer rounded-xl border p-3 transition-colors ${
              isSelected ? 'border-[#7FB69A] bg-[#F2F8F5]' : 'border-[#E3EBE6] bg-white hover:bg-[#F8FBF9]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#163527] line-clamp-2">{hospital.name}</p>
                <p className="mt-1 text-[11px] font-semibold text-[#2D6A4F]">{hospital.facilityType}</p>
                <p className="mt-0.5 text-xs font-medium text-[#587268]">{formatDistance(hospital.distanceKm)}</p>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 rounded-lg border-[#CDE0D6] text-[#1F6B4A]"
                onClick={(event) => {
                  event.stopPropagation();
                  onCallHospital(hospital);
                }}
              >
                <Phone className="w-3.5 h-3.5 mr-1" />
                {t('Call')}
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

type SelectedHospitalDetailsProps = {
  selectedHospital: Hospital | null;
  onCallHospital: (hospital: Hospital) => void;
  getDirectionsUrl: (hospital: Hospital) => string;
};

function SelectedHospitalDetails({ selectedHospital, onCallHospital, getDirectionsUrl }: SelectedHospitalDetailsProps) {
  const { t } = useI18n();
  if (!selectedHospital) {
    return (
      <div className="rounded-xl border border-dashed border-[#D8E4DD] bg-[#FAFCFA] p-4 text-sm text-[#5C6963]">
        {t('Select a hospital from map pins or the list to view complete details.')}
      </div>
    );
  }

  return (
    <article className="rounded-xl border border-[#D9E5DE] bg-[#FBFDFB] p-4 space-y-3">
      <div>
        <p className="text-sm font-semibold text-[#163728]">{selectedHospital.name}</p>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2D6A4F] mt-0.5">{selectedHospital.facilityType}</p>
        <p className="text-xs font-medium text-[#587268] mt-1">{formatDistance(selectedHospital.distanceKm)} away</p>
      </div>

      <div className="space-y-2 text-xs text-[#445A51]">
        <p className="flex items-start gap-2">
          <MapPin className="w-3.5 h-3.5 mt-0.5 text-[#5A8A74] shrink-0" />
          <span>{selectedHospital.address}</span>
        </p>
        <p className="flex items-start gap-2">
          <Phone className="w-3.5 h-3.5 mt-0.5 text-[#5A8A74] shrink-0" />
          <span>{selectedHospital.contactNumber}</span>
        </p>
        {selectedHospital.rating !== null && (
          <p className="text-[#445A51]">
            Rating: {selectedHospital.rating.toFixed(1)} / 5 ({selectedHospital.userRatingsTotal} reviews)
          </p>
        )}
        <p className="flex items-start gap-2">
          <Stethoscope className="w-3.5 h-3.5 mt-0.5 text-[#5A8A74] shrink-0" />
          <span>
            {selectedHospital.specialties.length > 0
              ? selectedHospital.specialties.join(', ')
              : t('Specialists information not listed')}
          </span>
        </p>
        <p className="flex items-start gap-2">
          <Building2 className="w-3.5 h-3.5 mt-0.5 text-[#5A8A74] shrink-0" />
          <span>{t('Operator')}: {selectedHospital.operatorName}</span>
        </p>
        <p className="flex items-start gap-2">
          <Clock3 className="w-3.5 h-3.5 mt-0.5 text-[#5A8A74] shrink-0" />
          <span>{t('Timings')}: {selectedHospital.openingHours}</span>
        </p>
        <p className="flex items-start gap-2">
          <Globe className="w-3.5 h-3.5 mt-0.5 text-[#5A8A74] shrink-0" />
          <span>{t('Website')}: {selectedHospital.website}</span>
        </p>
        <p className="flex items-start gap-2">
          <Mail className="w-3.5 h-3.5 mt-0.5 text-[#5A8A74] shrink-0" />
          <span>{t('Email')}: {selectedHospital.email}</span>
        </p>
        <p className="text-[#5A8A74]">{t('Emergency')}: {selectedHospital.emergencyService} | {t('PIN')}: {selectedHospital.postalCode}</p>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          className="h-8 border-[#CDE0D6] text-[#1F6B4A]"
          onClick={() => onCallHospital(selectedHospital)}
        >
          <Phone className="w-3.5 h-3.5 mr-1" />
          {t('Call Facility')}
        </Button>
        <a
          href={getDirectionsUrl(selectedHospital)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-8 items-center justify-center rounded-md bg-[#1F6B4A] px-3 text-xs font-semibold text-white hover:bg-[#19573D]"
        >
          <Navigation className="w-3.5 h-3.5 mr-1" />
          {t('Get Directions')}
        </a>
      </div>
    </article>
  );
}

export default function MapPage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const { t } = useI18n();

  const [center, setCenter] = useState<LatLngTuple>(INDIA_CENTER);
  const [locationSource, setLocationSource] = useState<WorkerLocationSource>('fallback');
  const [isResolvingLocation, setIsResolvingLocation] = useState(true);
  const [isLoadingHospitals, setIsLoadingHospitals] = useState(false);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [isMobileListOpen, setIsMobileListOpen] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<HospitalDataSource | null>(null);

  useEffect(() => {
    let isCancelled = false;

    const resolveLocationAndLoadHospitals = async () => {
      setIsResolvingLocation(true);
      setFetchError(null);
      setDataSource(null);

      let resolvedCenter: LatLngTuple | null = null;
      let source: WorkerLocationSource = 'fallback';

      try {
        resolvedCenter = await getBrowserCoordinates();
        source = 'gps';
      } catch {
        try {
          resolvedCenter = await geocodeProfileLocation(profile?.region, profile?.state);
          if (resolvedCenter) {
            source = 'profile';
          }
        } catch {
          resolvedCenter = null;
        }
      }

      if (!resolvedCenter) {
        resolvedCenter = INDIA_CENTER;
        source = 'fallback';
      }

      if (isCancelled) return;

      setCenter(resolvedCenter);
      setLocationSource(source);
      setIsResolvingLocation(false);

      setIsLoadingHospitals(true);
      try {
        const nearbyHospitals = await fetchNearbyHospitalsFromOsm(resolvedCenter);
        if (isCancelled) return;

        setHospitals(nearbyHospitals);
        setSelectedHospitalId(nearbyHospitals[0]?.id || null);
        setDataSource('openstreetmap');
      } catch (osmError) {
        if (isCancelled) return;

        const fallbackHospitals = createFallbackHospitals(resolvedCenter);
        setHospitals(fallbackHospitals);
        setSelectedHospitalId(fallbackHospitals[0]?.id || null);
        setDataSource('fallback');
        setFetchError(
          t('OpenStreetMap is currently unavailable: {{reason}}. Showing nearest fallback care facilities.', {
            reason: getErrorMessage(osmError, t('Unknown error')),
          })
        );
      } finally {
        if (!isCancelled) {
          setIsLoadingHospitals(false);
        }
      }
    };

    resolveLocationAndLoadHospitals();

    return () => {
      isCancelled = true;
    };
  }, [profile?.region, profile?.state, t]);

  const selectedHospital = useMemo(
    () => hospitals.find((hospital) => hospital.id === selectedHospitalId) || null,
    [hospitals, selectedHospitalId]
  );

  const locationMessage =
    locationSource === 'gps'
      ? t('Using your live device location')
      : locationSource === 'profile'
        ? t('Using profile region and state')
        : t('Using default regional center');

  const getDirectionsUrl = (hospital: Hospital): string =>
    `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(
      `${center[0]},${center[1]};${hospital.latitude},${hospital.longitude}`
    )}`;

  const handleCallHospital = (hospital: Hospital) => {
    const phone = sanitizePhone(hospital.contactNumber);
    if (!phone || phone === '+') {
      toast({
        title: t('Contact unavailable'),
        description: t('This hospital does not have a contact number in the dataset.'),
      });
      return;
    }

    window.location.href = `tel:${phone}`;
  };

  return (
    <div className="-m-4 md:-m-6 min-h-full bg-[#F7F9F5]">
      <section className="mx-auto w-full max-w-[1440px] px-4 md:px-6 py-5 md:py-6 space-y-4">
        <Card className="border-[#E1E9E3] bg-white shadow-[0_10px_24px_rgba(0,82,53,0.06)]">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-[#0C4C34] text-xl md:text-2xl">
              <MapPin className="w-6 h-6 text-[#1F6B4A]" />
              {t('Nearby Doctors, Clinics, and Hospitals')}
            </CardTitle>
            <p className="text-sm text-[#577067] flex items-center gap-2">
              <LocateFixed className="w-4 h-4" />
              {locationMessage}
            </p>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center rounded-full bg-[#ECF5EF] text-[#1F6B4A] px-2.5 py-1 font-semibold">
                {t('{{value}} care facilities found', { value: hospitals.length })}
              </span>
              {dataSource && (
                <span className="inline-flex items-center rounded-full bg-[#EEF4FF] text-[#1D4E9E] px-2.5 py-1 font-semibold">
                  {t('Source')}: {dataSource === 'openstreetmap' ? t('OpenStreetMap') : t('Fallback dataset')}
                </span>
              )}
              {fetchError && (
                <span className="inline-flex items-center rounded-full bg-[#FFF2E7] text-[#9A4A16] px-2.5 py-1 font-semibold">
                  {fetchError}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-4 items-stretch">
          <Card className="border-[#E1E9E3] bg-white shadow-[0_10px_24px_rgba(0,82,53,0.06)]">
            <CardContent className="p-3 md:p-4">
              <div className="relative h-[58vh] md:h-[64vh] lg:h-[72vh] overflow-hidden rounded-xl border border-[#DCE7E0] bg-[#F2F7F3]">
                <MapContainer center={center} zoom={12} scrollWheelZoom className="h-full w-full">
                  <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  />
                  <RecenterMap center={center} />

                  <Marker position={center} icon={workerMarkerIcon}>
                    <Popup>
                      <div className="min-w-[180px]">
                        <p className="font-semibold text-[#163527]">{t('Your Location')}</p>
                        <p className="text-xs text-[#5E6F67]">{locationMessage}</p>
                      </div>
                    </Popup>
                  </Marker>

                  {hospitals.map((hospital) => {
                    const isSelected = hospital.id === selectedHospitalId;

                    return (
                      <Marker
                        key={hospital.id}
                        position={[hospital.latitude, hospital.longitude]}
                        icon={isSelected ? selectedHospitalMarkerIcon : hospitalMarkerIcon}
                        eventHandlers={{
                          click: () => {
                            setSelectedHospitalId(hospital.id);
                          },
                        }}
                      >
                        <Popup>
                          <div className="min-w-[230px] space-y-2">
                            <p className="font-semibold text-[#153728]">{hospital.name}</p>
                            <p className="text-xs text-[#5E6F67]">{hospital.address}</p>
                            <p className="text-xs text-[#5E6F67]">{t('Contact')}: {hospital.contactNumber}</p>
                            {hospital.rating !== null && (
                              <p className="text-xs text-[#5E6F67]">
                                Rating: {hospital.rating.toFixed(1)} / 5 ({hospital.userRatingsTotal} reviews)
                              </p>
                            )}
                            <p className="text-xs text-[#5E6F67]">
                              {t('Specialists')}:{' '}
                              {hospital.specialties.length > 0 ? hospital.specialties.join(', ') : t('Not listed')}
                            </p>
                            <p className="text-xs font-medium text-[#1F6B4A]">{formatDistance(hospital.distanceKm)} away</p>
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 border-[#CDE0D6] text-[#1F6B4A]"
                                onClick={() => handleCallHospital(hospital)}
                              >
                                <Phone className="w-3.5 h-3.5 mr-1" />
                                {t('Call')}
                              </Button>
                              <a
                                href={getDirectionsUrl(hospital)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-8 items-center justify-center rounded-md bg-[#1F6B4A] px-3 text-xs font-semibold text-white hover:bg-[#19573D]"
                              >
                                <Navigation className="w-3.5 h-3.5 mr-1" />
                                {t('Get Directions')}
                              </a>
                            </div>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
                </MapContainer>

                {(isResolvingLocation || isLoadingHospitals) && (
                  <div className="absolute inset-0 z-[450] bg-white/75 backdrop-blur-[2px] flex items-center justify-center">
                    <div className="inline-flex items-center gap-2 rounded-full border border-[#D9E6DE] bg-white px-4 py-2 text-sm font-medium text-[#2B5746] shadow-sm">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {isResolvingLocation ? t('Resolving location...') : t('Loading nearby hospitals...')}
                    </div>
                  </div>
                )}

                {selectedHospital && (
                  <div className="absolute left-3 right-3 bottom-3 z-[500] rounded-xl border border-[#D5E3DB] bg-[#FFFEFB] p-3 shadow-[0_8px_18px_rgba(0,0,0,0.08)]">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#163728]">{selectedHospital.name}</p>
                        <p className="text-xs text-[#5E6F67] mt-0.5">{selectedHospital.address}</p>
                        <p className="text-xs text-[#5E6F67] mt-0.5">{t('Contact')}: {selectedHospital.contactNumber}</p>
                        {selectedHospital.rating !== null && (
                          <p className="text-xs text-[#5E6F67] mt-0.5">
                            Rating: {selectedHospital.rating.toFixed(1)} / 5 ({selectedHospital.userRatingsTotal} reviews)
                          </p>
                        )}
                        <p className="text-xs text-[#5E6F67] mt-0.5">
                          {t('Specialists')}: {selectedHospital.specialties.length > 0 ? selectedHospital.specialties.join(', ') : t('Not listed')}
                        </p>
                        <p className="text-xs font-medium text-[#1F6B4A] mt-1">{formatDistance(selectedHospital.distanceKm)} {t('from your location')}</p>
                      </div>
                      <Building2 className="w-4 h-4 text-[#5A8A74] shrink-0 mt-0.5" />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-8 border-[#CDE0D6] text-[#1F6B4A]"
                        onClick={() => handleCallHospital(selectedHospital)}
                      >
                        <Phone className="w-3.5 h-3.5 mr-1" />
                        {t('Call')}
                      </Button>
                      <a
                        href={getDirectionsUrl(selectedHospital)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center justify-center rounded-md bg-[#1F6B4A] px-3 text-xs font-semibold text-white hover:bg-[#19573D]"
                      >
                        <Navigation className="w-3.5 h-3.5 mr-1" />
                        {t('Get Directions')}
                      </a>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                className="mt-3 lg:hidden w-full h-10 rounded-lg border border-[#D7E5DC] bg-[#F7FBF8] text-[#1F6B4A] text-sm font-semibold inline-flex items-center justify-center gap-2"
                onClick={() => setIsMobileListOpen((prev) => !prev)}
              >
                {isMobileListOpen ? (
                  <>
                    {t('Hide Hospital List')}
                    <ChevronUp className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    {t('Show Hospital List')}
                    <ChevronDown className="w-4 h-4" />
                  </>
                )}
              </button>
            </CardContent>
          </Card>

          <aside className="hidden lg:block">
            <Card className="border-[#E1E9E3] bg-white shadow-[0_10px_24px_rgba(0,82,53,0.06)] sticky top-20 flex h-[58vh] md:h-[64vh] lg:h-[72vh] flex-col">
              <CardHeader className="pb-2">
                <CardTitle className="text-base text-[#163728]">{t('Nearby Care Facilities')}</CardTitle>
              </CardHeader>
              <CardContent className="flex-1 min-h-0 flex flex-col gap-4">
                <div className="max-h-[48%] overflow-y-auto pr-1 custom-scrollbar">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E746A] mb-2">{t('Selected Facility')}</p>
                  <SelectedHospitalDetails
                    selectedHospital={selectedHospital}
                    onCallHospital={handleCallHospital}
                    getDirectionsUrl={getDirectionsUrl}
                  />
                </div>
                <div className="pt-4 border-t border-[#E3EBE6] flex-1 min-h-0 overflow-y-auto pr-2 custom-scrollbar">
                  <HospitalList
                    hospitals={hospitals}
                    selectedHospitalId={selectedHospitalId}
                    onSelectHospital={setSelectedHospitalId}
                    onCallHospital={handleCallHospital}
                  />
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>

        {isMobileListOpen && (
          <Card className="lg:hidden border-[#E1E9E3] bg-white shadow-[0_10px_24px_rgba(0,82,53,0.06)] flex max-h-[72vh] flex-col">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-[#163728]">{t('Nearby Care Facilities')}</CardTitle>
            </CardHeader>
            <CardContent className="flex-1 min-h-0 flex flex-col gap-4">
              <div className="max-h-[38vh] overflow-y-auto pr-1 custom-scrollbar">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5E746A] mb-2">{t('Selected Facility')}</p>
                <SelectedHospitalDetails
                  selectedHospital={selectedHospital}
                  onCallHospital={handleCallHospital}
                  getDirectionsUrl={getDirectionsUrl}
                />
              </div>
              <div className="pt-4 border-t border-[#E3EBE6] flex-1 min-h-0 overflow-y-auto pr-1 custom-scrollbar">
                <HospitalList
                  hospitals={hospitals}
                  selectedHospitalId={selectedHospitalId}
                  onSelectHospital={setSelectedHospitalId}
                  onCallHospital={handleCallHospital}
                />
              </div>
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}