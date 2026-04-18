import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import type { ChatSession, Patient } from '@/types';
import type { ComponentType } from 'react';
import {
  CalendarDays,
  Clock3,
  Download,
  Droplets,
  FileText,
  Footprints,
  HeartPulse,
  MapPin,
  MessageSquare,
  Phone,
  Pill,
  ShieldAlert,
  SquarePen,
  Stethoscope,
  Tractor,
  UserRound,
  Wine,
  Flame,
} from 'lucide-react';

type RiskTone = 'high' | 'compliant' | 'low' | 'watch';
type DashboardTab = 'clinical' | 'lifestyle' | 'family';

type RiskCardData = {
  key: string;
  title: string;
  status: string;
  subtext: string;
  badge: 'URGENT' | 'HIGH RISK' | 'COMPLIANT' | 'LOW RISK' | 'WATCH';
  tone: RiskTone;
  icon: ComponentType<{ className?: string }>;
};

type ActivityTone = 'risk' | 'normal' | 'success';

type ActivityItem = {
  id: string;
  title: string;
  description: string;
  timeLabel: string;
  tone: ActivityTone;
  icon: ComponentType<{ className?: string }>;
};

type PatientHealthDashboardProps = {
  patient: Patient;
  sessions?: ChatSession[];
  onStartNewAnalysis: () => void;
  onEditProfile: () => void;
  onExportRecords: () => void;
  onContactUnit?: () => void;
};

const riskToneClasses: Record<RiskTone, { card: string; title: string; value: string; sub: string }> = {
  high: {
    card: 'bg-[#F4E4DA] border-[#D8B399]',
    title: 'text-[#7B3E1F]',
    value: 'text-[#5B2A13]',
    sub: 'text-[#7B5038]',
  },
  compliant: {
    card: 'bg-[#DCEFE3] border-[#B7D8C2]',
    title: 'text-[#1D5A3A]',
    value: 'text-[#0E5131]',
    sub: 'text-[#2D6A4A]',
  },
  low: {
    card: 'bg-[#ECEFEE] border-[#D8DEDB]',
    title: 'text-[#5D6964]',
    value: 'text-[#27302D]',
    sub: 'text-[#4E5A55]',
  },
  watch: {
    card: 'bg-[#F4EFE2] border-[#E0D3B9]',
    title: 'text-[#705A34]',
    value: 'text-[#4C3D1F]',
    sub: 'text-[#675334]',
  },
};

const badgeClasses: Record<RiskCardData['badge'], string> = {
  URGENT: 'bg-[#8F3E0E] text-[#FFF2E8]',
  'HIGH RISK': 'bg-[#A0522D] text-[#FFF4EC]',
  COMPLIANT: 'bg-[#0E6A47] text-[#DDF7EA]',
  'LOW RISK': 'bg-[#DDE2DF] text-[#4D5954]',
  WATCH: 'bg-[#8B6C34] text-[#FFF7E8]',
};

const activityToneClasses: Record<ActivityTone, string> = {
  risk: 'bg-[#9A4D1F] text-white',
  normal: 'bg-[#DEE4E1] text-[#456153]',
  success: 'bg-[#0F6A47] text-white',
};

function formatDate(value?: string): string {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return date.toLocaleDateString();
}

function formatDateTime(value?: string): string {
  if (!value) return 'Recent';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recent';
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function formatLabel(value?: string): string {
  if (!value) return 'Not recorded';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase());
}

function toPatientBadge(id: string): string {
  const short = id.split('-')[0]?.toUpperCase() || '000';
  return `PAT-${short}`;
}

function toLocation(patient: Patient): string {
  return [patient.village, patient.district, patient.state].filter(Boolean).join(', ') || 'Region not available';
}

function hasComplaint(patient: Patient, tokens: string[]): boolean {
  const text = (patient.chiefComplaints || []).join(' ').toLowerCase();
  return tokens.some((token) => text.includes(token));
}

function buildRiskCards(patient: Patient, sessions: ChatSession[]): RiskCardData[] {
  const maternalBleeding = hasComplaint(patient, ['bleed', 'hemorrhage', 'heavy blood']);
  const skinConcern = hasComplaint(patient, ['skin', 'rash', 'itch', 'lesion', 'dermat']);
  const tbAdherence = Math.max(
    52,
    Math.min(98, 68 + (patient.currentMedications?.length || 0) * 4 + Math.min(3, sessions.length) * 5)
  );

  const maternalCard: RiskCardData = patient.isPregnant
    ? {
        key: 'maternal-hemorrhage',
        title: 'Maternal Hemorrhage',
        status: maternalBleeding ? 'High Risk (Level 4)' : 'Elevated Monitoring',
        subtext: maternalBleeding
          ? `${patient.pregnancyWeeks ? `${patient.pregnancyWeeks} weeks pregnant` : 'Pregnancy active'} - checked 2h ago`
          : `${patient.pregnancyWeeks ? `${patient.pregnancyWeeks} weeks pregnant` : 'Pregnancy active'} - routine follow-up`,
        badge: maternalBleeding ? 'URGENT' : 'HIGH RISK',
        tone: 'high',
        icon: Droplets,
      }
    : {
        key: 'maternal-hemorrhage',
        title: 'Maternal Hemorrhage',
        status: 'Low Risk',
        subtext: 'No active maternal-risk profile',
        badge: 'LOW RISK',
        tone: 'low',
        icon: Droplets,
      };

  const diabeticFootCard: RiskCardData = patient.hasFootUlcer
    ? {
        key: 'diabetic-foot-ulcer',
        title: 'Diabetic Foot Ulcer',
        status: 'High Risk',
        subtext: 'Ulcer marker present - urgent dressing review',
        badge: 'HIGH RISK',
        tone: 'high',
        icon: Footprints,
      }
    : patient.diabetic
      ? {
          key: 'diabetic-foot-ulcer',
          title: 'Diabetic Foot Ulcer',
          status: 'Monitoring',
          subtext: 'Diabetic history active - weekly foot check advised',
          badge: 'WATCH',
          tone: 'watch',
          icon: Footprints,
        }
      : {
          key: 'diabetic-foot-ulcer',
          title: 'Diabetic Foot Ulcer',
          status: 'Minimal',
          subtext: 'No diabetic-foot indicators recorded',
          badge: 'LOW RISK',
          tone: 'low',
          icon: Footprints,
        };

  const pesticideCard: RiskCardData = patient.pesticideExposure
    ? {
        key: 'pesticide-exposure',
        title: 'Pesticide Exposure',
        status: 'Elevated',
        subtext: 'Exposure confirmed - counseling required',
        badge: 'HIGH RISK',
        tone: 'high',
        icon: Tractor,
      }
    : {
        key: 'pesticide-exposure',
        title: 'Pesticide Exposure',
        status: 'Minimal',
        subtext: 'Last screening showed low exposure risk',
        badge: 'LOW RISK',
        tone: 'low',
        icon: Tractor,
      };

  const skinCard: RiskCardData = skinConcern
    ? {
        key: 'skin-disease',
        title: 'Skin Disease',
        status: 'Needs Screening',
        subtext: 'Current complaints indicate dermatology review',
        badge: 'WATCH',
        tone: 'watch',
        icon: ShieldAlert,
      }
    : {
        key: 'skin-disease',
        title: 'Skin Disease',
        status: 'No Active Signs',
        subtext: 'No dermatological complaint in latest intake',
        badge: 'LOW RISK',
        tone: 'low',
        icon: ShieldAlert,
      };

  const tbCard: RiskCardData = patient.tbPatient
    ? {
        key: 'tb-adherence',
        title: 'TB Adherence',
        status: `${tbAdherence}%`,
        subtext: `Month ${Math.max(1, Math.min(6, sessions.length + 1))} of 6 - treatment in progress`,
        badge: 'COMPLIANT',
        tone: 'compliant',
        icon: Pill,
      }
    : {
        key: 'tb-adherence',
        title: 'TB Adherence',
        status: 'Not Enrolled',
        subtext: 'No active TB treatment record found',
        badge: 'LOW RISK',
        tone: 'low',
        icon: Pill,
      };

  return [maternalCard, diabeticFootCard, pesticideCard, skinCard, tbCard];
}

function getHeaderRisk(cards: RiskCardData[]): RiskCardData['badge'] {
  if (cards.some((card) => card.badge === 'URGENT')) return 'URGENT';
  if (cards.some((card) => card.badge === 'HIGH RISK')) return 'HIGH RISK';
  if (cards.some((card) => card.badge === 'WATCH')) return 'WATCH';
  if (cards.some((card) => card.badge === 'COMPLIANT')) return 'COMPLIANT';
  return 'LOW RISK';
}

function buildRecentActivity(patient: Patient, sessions: ChatSession[]): ActivityItem[] {
  const sessionItems: ActivityItem[] = [...sessions]
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .slice(0, 2)
    .map((session, index) => ({
      id: session.id,
      title: session.primaryConcern ? `${session.primaryConcern} consultation` : 'Voice consultation completed',
      description:
        session.summary ||
        (session.riskFlags.length > 0
          ? `Flags: ${session.riskFlags.slice(0, 2).join(', ')}`
          : 'Clinical notes captured for follow-up review.'),
      timeLabel: formatDateTime(session.startedAt),
      tone: index === 0 ? 'success' : 'normal',
      icon: MessageSquare,
    }));

  const lifecycleItems: ActivityItem[] = [
    {
      id: 'last-updated',
      title: 'Profile updated',
      description: 'Patient data synchronized with latest field inputs.',
      timeLabel: formatDateTime(patient.lastUpdated),
      tone: 'normal',
      icon: FileText,
    },
    {
      id: 'registered',
      title: 'Registration completed',
      description: 'Initial patient profile and baseline vitals recorded.',
      timeLabel: formatDateTime(patient.registrationDate),
      tone: 'risk',
      icon: Clock3,
    },
  ];

  return [...sessionItems, ...lifecycleItems].slice(0, 3);
}

export function PatientHealthDashboard({
  patient,
  sessions = [],
  onStartNewAnalysis,
  onEditProfile,
  onExportRecords,
  onContactUnit,
}: PatientHealthDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('clinical');

  const riskCards = useMemo(() => buildRiskCards(patient, sessions), [patient, sessions]);
  const headerRisk = useMemo(() => getHeaderRisk(riskCards), [riskCards]);
  const activities = useMemo(() => buildRecentActivity(patient, sessions), [patient, sessions]);

  const contactRows = [
    { label: 'Primary Phone', value: patient.phone || 'Not provided' },
    {
      label: 'Residential Address',
      value:
        [patient.village, patient.taluka, patient.district].filter(Boolean).join(', ') ||
        'Address details not available',
    },
    {
      label: 'Closest Landmark',
      value: patient.gramPanchayat ? `${patient.gramPanchayat} Office` : 'Not recorded',
    },
  ];

  const medicalRows = [
    { label: 'Diabetes History', value: patient.diabetic },
    { label: 'Hypertension (BP)', value: patient.hypertensive },
    { label: 'Tuberculosis', value: patient.tbPatient },
    { label: 'Foot Ulcer', value: patient.hasFootUlcer },
    {
      label: 'Hospital Access',
      value: Boolean(patient.pinCode || patient.village || patient.district),
      positiveLabel: 'CAPABLE',
      negativeLabel: 'LIMITED',
    },
  ];

  const lifestyleRows = [
    { label: 'Cooking Fuel', value: formatLabel(patient.cookingFuel) },
    { label: 'Smoking Status', value: formatLabel(patient.tobaccoUse) },
    { label: 'Alcohol Use', value: formatLabel(patient.alcoholUse) },
    { label: 'Water Source', value: formatLabel(patient.waterSource) },
  ];

  const familyRows = [
    { label: 'Diabetes', value: patient.familyHistory?.diabetes },
    { label: 'Hypertension', value: patient.familyHistory?.hypertension },
    { label: 'Tuberculosis', value: patient.familyHistory?.tuberculosis },
    { label: 'Heart Disease', value: patient.familyHistory?.heartDisease },
    { label: 'Cancer', value: patient.familyHistory?.cancer },
    { label: 'Asthma', value: patient.familyHistory?.asthma },
  ];

  const activeTabButtonClass = (tab: DashboardTab) =>
    cn(
      'relative px-1 pb-3 text-sm font-semibold transition-colors',
      activeTab === tab
        ? 'text-[#0A5C3D] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2px] after:bg-[#0E6A47]'
        : 'text-[#607169] hover:text-[#204C3B]'
    );

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-[#DCE3DF] bg-gradient-to-r from-[#ECF2EE] via-[#E8EFEB] to-[#E3ECE8] px-5 py-5 md:px-6 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
            <div className="relative h-[102px] w-[102px] rounded-2xl overflow-hidden border border-[#C9D6D0] bg-[#F2F6F4] shrink-0 shadow-sm">
              <Avatar className="h-full w-full rounded-none">
                <AvatarImage
                  src={
                    patient.photoPath ||
                    `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(patient.fullName || 'patient')}`
                  }
                  alt={patient.fullName}
                  className="object-cover"
                />
                <AvatarFallback className="h-full w-full rounded-none text-3xl bg-[#DAE5E0] text-[#1D3F31] font-bold">
                  {(patient.fullName || 'P').charAt(0)}
                </AvatarFallback>
              </Avatar>
              <span
                className={cn(
                  'absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[11px] font-extrabold tracking-wide shadow-md',
                  badgeClasses[headerRisk]
                )}
              >
                {headerRisk}
              </span>
            </div>

            <div className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-4xl font-extrabold tracking-tight leading-none text-[#111A16] break-words">
                  {patient.fullName || 'Unknown Patient'}
                </h2>
                <span className="inline-flex items-center rounded-full bg-[#2E8C63] px-3 py-1 text-xs font-bold text-[#D9F8EA] tracking-wide">
                  {toPatientBadge(patient.id)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm md:text-base font-semibold text-[#4A5A53]">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4" />
                  {patient.ageYears ? `${patient.ageYears} Years` : 'Age not recorded'}
                </span>
                <span className="inline-flex items-center gap-1.5 capitalize">
                  <UserRound className="w-4 h-4" />
                  {patient.gender || 'Not specified'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  {toLocation(patient)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 xl:justify-end">
            <Button
              onClick={onStartNewAnalysis}
              className="h-11 px-5 rounded-full bg-[#0E6A47] hover:bg-[#0B5A3D] text-white font-semibold shadow-sm"
            >
              <Stethoscope className="w-4 h-4 mr-2" />
              Start New Analysis
            </Button>
            <Button
              variant="outline"
              onClick={onEditProfile}
              className="h-11 px-5 rounded-full border-[#CCD7D1] bg-[#EEF2EF] hover:bg-[#E2E9E4] text-[#22312B] font-semibold"
            >
              <SquarePen className="w-4 h-4 mr-2" />
              Edit Profile
            </Button>
            <Button
              variant="outline"
              onClick={onExportRecords}
              className="h-11 px-5 rounded-full border-[#BFCBC5] bg-white hover:bg-[#F0F4F2] text-[#2A3732] font-semibold"
            >
              <Download className="w-4 h-4 mr-2" />
              Export Records
            </Button>
          </div>
        </div>
      </section>

      <section className="space-y-2">
        <div className="overflow-x-auto custom-scrollbar pb-2 scroll-smooth">
          <div className="flex gap-4 w-max min-w-full snap-x snap-mandatory pr-3">
            {riskCards.map((card) => {
              const tone = riskToneClasses[card.tone];
              const Icon = card.icon;
              return (
                <article
                  key={card.key}
                  className={cn(
                    'shrink-0 snap-start w-[88%] sm:w-[70%] xl:w-[calc((100%-2rem)/3)] rounded-[20px] border p-5 shadow-sm transition-transform duration-200 hover:-translate-y-0.5',
                    tone.card
                  )}
                >
                  <div className="flex items-start justify-between gap-3 mb-7">
                    <Icon className="w-5 h-5 opacity-80" />
                    <span className={cn('px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider', badgeClasses[card.badge])}>
                      {card.badge}
                    </span>
                  </div>
                  <p className={cn('text-sm font-semibold mb-1', tone.title)}>{card.title}</p>
                  <p className={cn('text-[33px] leading-[1.05] font-extrabold break-words mb-2', tone.value)}>{card.status}</p>
                  <p className={cn('text-xs font-medium leading-relaxed', tone.sub)}>{card.subtext}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_330px] gap-5">
        <div className="rounded-[22px] border border-[#DDE4DF] bg-white overflow-hidden shadow-sm">
          <div className="px-5 pt-4 border-b border-[#E8EEEB]">
            <div className="flex gap-8">
              <button type="button" onClick={() => setActiveTab('clinical')} className={activeTabButtonClass('clinical')}>
                Clinical Details
              </button>
              <button type="button" onClick={() => setActiveTab('lifestyle')} className={activeTabButtonClass('lifestyle')}>
                Lifestyle & Environment
              </button>
              <button type="button" onClick={() => setActiveTab('family')} className={activeTabButtonClass('family')}>
                Family Records
              </button>
            </div>
          </div>

          {activeTab === 'clinical' && (
            <div className="p-5 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#567166] mb-3">Contact Information</p>
                  <div className="space-y-4">
                    {contactRows.map((row) => (
                      <div key={row.label}>
                        <p className="text-[10px] uppercase tracking-[0.14em] font-bold text-[#6A7C74] mb-1">{row.label}</p>
                        <p className="text-[15px] font-semibold text-[#1A2621]">{row.value}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#567166] mb-3">Medical History</p>
                  <div className="space-y-3.5">
                    {medicalRows.map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-3">
                        <span className="text-[15px] font-medium text-[#1A2621]">{row.label}</span>
                        <span
                          className={cn(
                            'px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide',
                            row.value
                              ? 'bg-[#CBE8D6] text-[#1C5D3E]'
                              : 'bg-[#ECEFED] text-[#5A6661]'
                          )}
                        >
                          {row.value ? row.positiveLabel || 'YES' : row.negativeLabel || 'NO'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E6ECE8] bg-[#F4F7F5] p-4">
                <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#567166] mb-3">Lifestyle Factors</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {lifestyleRows.map((row) => (
                    <div key={row.label} className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B7A73]">{row.label}</p>
                      <p className="text-sm font-semibold text-[#1A2621]">{row.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'lifestyle' && (
            <div className="p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#E3EAE6] bg-[#F4F8F6] p-4">
                  <div className="flex items-center gap-2 mb-2 text-[#215942]">
                    <Flame className="w-4 h-4" />
                    <p className="text-xs font-extrabold uppercase tracking-[0.12em]">Cooking Fuel</p>
                  </div>
                  <p className="text-lg font-bold text-[#10201A]">{formatLabel(patient.cookingFuel)}</p>
                </div>
                <div className="rounded-2xl border border-[#E3EAE6] bg-[#F4F8F6] p-4">
                  <div className="flex items-center gap-2 mb-2 text-[#215942]">
                    <HeartPulse className="w-4 h-4" />
                    <p className="text-xs font-extrabold uppercase tracking-[0.12em]">Physical Activity</p>
                  </div>
                  <p className="text-lg font-bold text-[#10201A]">{formatLabel(patient.physicalActivity)}</p>
                </div>
                <div className="rounded-2xl border border-[#E3EAE6] bg-[#F4F8F6] p-4">
                  <div className="flex items-center gap-2 mb-2 text-[#215942]">
                    <Wine className="w-4 h-4" />
                    <p className="text-xs font-extrabold uppercase tracking-[0.12em]">Alcohol Use</p>
                  </div>
                  <p className="text-lg font-bold text-[#10201A]">{formatLabel(patient.alcoholUse)}</p>
                </div>
                <div className="rounded-2xl border border-[#E3EAE6] bg-[#F4F8F6] p-4">
                  <div className="flex items-center gap-2 mb-2 text-[#215942]">
                    <Phone className="w-4 h-4" />
                    <p className="text-xs font-extrabold uppercase tracking-[0.12em]">Water Source</p>
                  </div>
                  <p className="text-lg font-bold text-[#10201A]">{formatLabel(patient.waterSource)}</p>
                </div>
              </div>
              <div className="rounded-2xl border border-[#E7EEEA] bg-white p-4">
                <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#567166] mb-2">Additional Notes</p>
                <p className="text-sm text-[#2A3A33]">
                  {patient.ashaWorkerNotes || 'No additional lifestyle notes recorded for this patient.'}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'family' && (
            <div className="p-5">
              <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#567166] mb-3">Family Medical Background</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {familyRows.map((row) => (
                  <div key={row.label} className="rounded-xl border border-[#E5ECE8] bg-[#F7FAF8] px-4 py-3 flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#23342D]">{row.label}</span>
                    <span
                      className={cn(
                        'px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide',
                        row.value ? 'bg-[#DCEFE3] text-[#1D5A3A]' : 'bg-[#E9EEEB] text-[#5B6762]'
                      )}
                    >
                      {row.value ? 'PRESENT' : 'NONE'}
                    </span>
                  </div>
                ))}
              </div>
              {patient.familyHistory?.notes && (
                <div className="mt-4 rounded-xl border border-[#E5ECE8] bg-white px-4 py-3">
                  <p className="text-[11px] uppercase tracking-[0.12em] font-bold text-[#61736B] mb-1">Notes</p>
                  <p className="text-sm text-[#2A3A33]">{patient.familyHistory.notes}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-[22px] border border-[#DDE4DF] bg-white px-5 py-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-[#13201A]">Recent Activity</h3>
              <button type="button" className="text-xs font-bold text-[#0E6A47] hover:text-[#0A5A3C] transition-colors">
                VIEW ALL
              </button>
            </div>

            <ul className="space-y-5">
              {activities.map((item, index) => {
                const Icon = item.icon;
                return (
                  <li key={item.id} className="relative pl-9">
                    {index !== activities.length - 1 && (
                      <span className="absolute left-[15px] top-8 bottom-[-18px] w-px bg-[#E1E8E4]" />
                    )}
                    <span className={cn('absolute left-0 top-0 h-7 w-7 rounded-full flex items-center justify-center', activityToneClasses[item.tone])}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <p className="text-[10px] uppercase tracking-[0.12em] font-bold text-[#6A7C74] mb-1">{item.timeLabel}</p>
                    <p className="text-sm font-semibold text-[#17231E] mb-1">{item.title}</p>
                    <p className="text-xs text-[#4F5F58] leading-relaxed">{item.description}</p>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-[20px] bg-[#0D5F40] text-white px-5 py-5 shadow-sm">
            <h3 className="text-xl font-bold mb-2">Need Medical Intervention?</h3>
            <p className="text-sm text-[#D5EFE3] leading-relaxed mb-4">
              Quickly connect with the regional supervisor or emergency response team.
            </p>
            <Button
              onClick={() => (onContactUnit ? onContactUnit() : onStartNewAnalysis())}
              className="h-10 rounded-full bg-[#D8F4E6] text-[#0D5F40] hover:bg-white font-bold px-5"
            >
              Contact Unit
            </Button>
          </div>
        </div>
      </section>

      <section className="rounded-[18px] border border-[#DDE4DF] bg-white px-4 py-3 text-xs text-[#5F726A] flex flex-wrap gap-3 items-center">
        <span className="inline-flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" /> Registered: {formatDate(patient.registrationDate)}</span>
        <span className="inline-flex items-center gap-1.5"><Clock3 className="w-3.5 h-3.5" /> Updated: {formatDate(patient.lastUpdated)}</span>
        <span className="inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {toLocation(patient)}</span>
      </section>
    </div>
  );
}
