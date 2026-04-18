from __future__ import annotations

import json
import math
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException, Query

from ..config import GOOGLE_MAPS_API_KEY


router = APIRouter(tags=["hospitals"])

GOOGLE_PLACES_NEARBY_URL = "https://maps.googleapis.com/maps/api/place/nearbysearch/json"
GOOGLE_PLACES_DETAILS_URL = "https://maps.googleapis.com/maps/api/place/details/json"

DETAILS_CACHE_TTL_SECONDS = 60 * 60 * 6
_DETAILS_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}


def _haversine_km(start_lat: float, start_lon: float, end_lat: float, end_lon: float) -> float:
    earth_radius_km = 6371.0
    d_lat = math.radians(end_lat - start_lat)
    d_lon = math.radians(end_lon - start_lon)
    lat1 = math.radians(start_lat)
    lat2 = math.radians(end_lat)

    a = (
        math.sin(d_lat / 2) ** 2
        + math.sin(d_lon / 2) ** 2 * math.cos(lat1) * math.cos(lat2)
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return earth_radius_km * c


def _google_get(url: str, params: dict[str, Any]) -> dict[str, Any]:
    if not GOOGLE_MAPS_API_KEY:
        raise HTTPException(
            status_code=503,
            detail={
                "error": "GOOGLE_MAPS_API_KEY is missing on backend. Add it to .env to enable rich hospital metadata.",
            },
        )

    query_params = {**params, "key": GOOGLE_MAPS_API_KEY}
    request_url = f"{url}?{urlencode(query_params)}"
    request = Request(
        request_url,
        headers={
            "Accept": "application/json",
            "User-Agent": "AarogyaSampark/1.0",
        },
    )

    try:
        with urlopen(request, timeout=15) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError) as exc:
        raise HTTPException(
            status_code=502,
            detail={"error": f"Unable to reach Google Places API: {exc}"},
        ) from exc

    status = payload.get("status", "UNKNOWN")
    if status not in {"OK", "ZERO_RESULTS"}:
        message = payload.get("error_message") or status
        raise HTTPException(status_code=502, detail={"error": f"Google Places API error: {message}"})

    return payload


def _normalize_phone(value: str | None) -> str:
    if not value:
        return "Not available"
    return value.strip() or "Not available"


def _extract_postal_code(address_components: list[dict[str, Any]] | None) -> str:
    if not address_components:
        return "Not listed"

    for component in address_components:
        types = component.get("types") or []
        if "postal_code" in types:
            return component.get("long_name") or component.get("short_name") or "Not listed"

    return "Not listed"


def _format_opening_hours(details: dict[str, Any]) -> str:
    opening_hours = details.get("opening_hours") or {}
    weekday_text = opening_hours.get("weekday_text") or []
    if weekday_text:
        return " | ".join(weekday_text)

    if opening_hours.get("open_now") is True:
        return "Open now"
    if opening_hours.get("open_now") is False:
        return "Closed now"

    return "Not listed"


def _normalize_specialty(value: str) -> str:
    cleaned = value.replace("_", " ").strip()
    if not cleaned:
        return ""
    return " ".join(part[:1].upper() + part[1:].lower() for part in cleaned.split())


def _extract_specialties(name: str, types: list[str]) -> list[str]:
    mapped = {
        "hospital": "General Medicine",
        "doctor": "General Medicine",
        "dentist": "Dentistry",
        "physiotherapist": "Physiotherapy",
        "pharmacy": "Pharmacy",
    }

    specialties = [_normalize_specialty(mapped.get(entry, entry)) for entry in types]

    lowered_name = name.lower()
    keyword_specialties = {
        "maternity": "Obstetrics",
        "women": "Gynecology",
        "child": "Pediatrics",
        "pediatric": "Pediatrics",
        "cardiac": "Cardiology",
        "heart": "Cardiology",
        "eye": "Ophthalmology",
        "ortho": "Orthopedics",
        "trauma": "Emergency",
        "emergency": "Emergency",
        "cancer": "Oncology",
        "neuro": "Neurology",
    }

    for keyword, specialty in keyword_specialties.items():
        if keyword in lowered_name:
            specialties.append(specialty)

    deduped = []
    seen = set()
    for specialty in specialties:
        if not specialty:
            continue
        key = specialty.lower()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(specialty)

    return deduped[:8]


def _is_government_facility(name: str, address: str, types: list[str]) -> bool:
    lowered = f"{name} {address}".lower()
    name_hints = [
        "government",
        "govt",
        "district hospital",
        "civil hospital",
        "community health centre",
        "community health center",
        "primary health centre",
        "primary health center",
        "sub district",
        "state hospital",
        "municipal",
        "public hospital",
    ]

    if any(hint in lowered for hint in name_hints):
        return True

    return "local_government_office" in types


def _to_float(value: Any) -> float | None:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(parsed):
        return None
    return parsed


def _get_place_details(place_id: str) -> dict[str, Any]:
    now = time.time()
    cached = _DETAILS_CACHE.get(place_id)
    if cached and now - cached[0] < DETAILS_CACHE_TTL_SECONDS:
        return cached[1]

    payload = _google_get(
        GOOGLE_PLACES_DETAILS_URL,
        {
            "place_id": place_id,
            "fields": ",".join(
                [
                    "place_id",
                    "name",
                    "formatted_address",
                    "formatted_phone_number",
                    "international_phone_number",
                    "opening_hours",
                    "website",
                    "url",
                    "types",
                    "rating",
                    "user_ratings_total",
                    "business_status",
                    "address_component",
                    "geometry",
                ]
            ),
        },
    )

    details = payload.get("result") or {}
    _DETAILS_CACHE[place_id] = (now, details)
    return details


def _merge_place_result(result: dict[str, Any], details: dict[str, Any], origin_lat: float, origin_lon: float) -> dict[str, Any] | None:
    base = details or result

    geometry = (base.get("geometry") or result.get("geometry") or {}).get("location") or {}
    latitude = _to_float(geometry.get("lat"))
    longitude = _to_float(geometry.get("lng"))

    if latitude is None or longitude is None:
        return None

    name = base.get("name") or result.get("name") or "Government Hospital"
    address = (
        base.get("formatted_address")
        or result.get("vicinity")
        or result.get("formatted_address")
        or "Address not available"
    )

    types = list(base.get("types") or result.get("types") or [])
    rating = _to_float(base.get("rating"))

    contact_number = _normalize_phone(
        base.get("formatted_phone_number")
        or base.get("international_phone_number")
        or result.get("formatted_phone_number")
    )

    place_id = base.get("place_id") or result.get("place_id") or ""
    website = base.get("website") or "Not available"
    maps_url = base.get("url") or f"https://www.google.com/maps/search/?api=1&query={latitude},{longitude}"
    opening_hours = _format_opening_hours(base)
    postal_code = _extract_postal_code(base.get("address_component") or result.get("address_components"))

    is_government = _is_government_facility(name, address, types)
    specialties = _extract_specialties(name, types)

    emergency_service = "Available" if "hospital" in types else "Check with hospital"

    return {
        "id": place_id or f"google-{hash((name, latitude, longitude))}",
        "placeId": place_id or "",
        "name": name,
        "latitude": latitude,
        "longitude": longitude,
        "contactNumber": contact_number,
        "address": address,
        "specialties": specialties,
        "emergencyService": emergency_service,
        "operatorName": "Not listed",
        "openingHours": opening_hours,
        "website": website,
        "email": "Not available",
        "postalCode": postal_code,
        "distanceKm": _haversine_km(origin_lat, origin_lon, latitude, longitude),
        "rating": rating,
        "userRatingsTotal": int(base.get("user_ratings_total") or 0),
        "mapsUrl": maps_url,
        "source": "google_places",
        "isGovernment": is_government,
        "businessStatus": base.get("business_status") or result.get("business_status") or "UNKNOWN",
    }


@router.get("/api/hospitals/nearby-rich")
def nearby_rich_hospitals(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    radius_m: int = Query(18000, ge=1000, le=50000),
    limit: int = Query(20, ge=1, le=30),
    government_only: bool = Query(True),
):
    payload = _google_get(
        GOOGLE_PLACES_NEARBY_URL,
        {
            "location": f"{lat},{lon}",
            "radius": radius_m,
            "type": "hospital",
            "language": "en",
        },
    )

    results = payload.get("results") or []
    candidate_count = min(len(results), max(limit * 3, 25))
    candidates = results[:candidate_count]

    enriched: list[dict[str, Any]] = []
    all_enriched: list[dict[str, Any]] = []

    for result in candidates:
        place_id = result.get("place_id")
        details: dict[str, Any] = {}

        if place_id:
            try:
                details = _get_place_details(place_id)
            except HTTPException:
                details = {}

        merged = _merge_place_result(result, details, lat, lon)
        if not merged:
            continue

        all_enriched.append(merged)

        if government_only and not merged.get("isGovernment"):
            continue

        enriched.append(merged)

    chosen = enriched if enriched else all_enriched
    chosen.sort(key=lambda item: item.get("distanceKm", 9999))
    chosen = chosen[:limit]

    return {
        "source": "google_places",
        "hospitals": chosen,
        "returned": len(chosen),
        "totalCandidates": len(results),
        "governmentFiltered": bool(government_only),
    }
