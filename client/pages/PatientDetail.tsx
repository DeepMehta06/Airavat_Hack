import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getPatientById, getSessionsByPatient } from '@/services/idb';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Droplets,
  FileText,
  HeartPulse,
  ListChecks,
  MapPin,
  MessageSquare,
  Phone,
  Pill,
  ShieldAlert,
  SquarePen,
  Stethoscope,
  Tractor,
  UserRound,
} from 'lucide-react';
import { ChatSession, Patient } from '@/types';
import { useI18n } from '@/i18n';

type DetailTab = 'clinical' | 'lifestyle' | 'family';
type ChecklistStatus = 'Completed' | 'Pending';
type ChecklistPriority = 'Low' | 'Medium' | 'High';

type AssessmentChecklistItem = {
  id: string;
  task: string;
  status: ChecklistStatus;
  priority: ChecklistPriority;
  notes: string;
  sourceHint: string;
};

function toPatientCode(id: string): string {
  return `PAT-${id.split('-')[0]?.toUpperCase() || '000'}`;
}

function toLocation(patient: Patient): string {
  return [patient.village, patient.district, patient.state].filter(Boolean).join(', ') || 'Region not available';
}

function hasBleedingComplaint(patient: Patient): boolean {
  return (patient.chiefComplaints || []).join(' ').toLowerCase().includes('bleed');
}

function hasSkinComplaint(patient: Patient): boolean {
  const text = (patient.chiefComplaints || []).join(' ').toLowerCase();
  return ['skin', 'rash', 'itch', 'lesion', 'ulcer', 'dermat'].some((token) => text.includes(token));
}

function formatValue(value?: string): string {
  if (!value) return 'Not recorded';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase());
}

function formatDateTime(value?: string): string {
  if (!value) return 'Recent';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recent';
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function latestSession(sessions: ChatSession[]): ChatSession | undefined {
  return [...sessions].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())[0];
}

function buildChecklist(patient: Patient, sessions: ChatSession[]): AssessmentChecklistItem[] {
  const recentSession = latestSession(sessions);

  const llmContext = [
    recentSession?.primaryConcern,
    recentSession?.summary,
    (recentSession?.riskFlags || []).join(' '),
    (patient.chiefComplaints || []).join(' '),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const maternalDetected =
    patient.isPregnant || llmContext.includes('pregnan') || llmContext.includes('bleed') || llmContext.includes('hemorrhage');
  const tbDetected =
    patient.tbPatient || llmContext.includes('tuberculosis') || llmContext.includes(' tb ') || llmContext.startsWith('tb');
  const pesticideDetected = patient.pesticideExposure || llmContext.includes('pesticide') || llmContext.includes('chemical');

  const items: AssessmentChecklistItem[] = [
    {
      id: 'identity-check',
      task: 'Confirm identity, age, and contact details with patient/caregiver',
      status: patient.phone ? 'Completed' : 'Pending',
      priority: 'Low',
      notes: patient.phone ? 'Phone number already captured.' : '',
      sourceHint: 'Generated from profile completeness',
    },
    {
      id: 'complaint-validation',
      task: 'Validate chief complaints from initial intake',
      status: (patient.chiefComplaints || []).length > 0 ? 'Completed' : 'Pending',
      priority: 'Medium',
      notes: (patient.chiefComplaints || []).slice(0, 2).join(', '),
      sourceHint: 'Generated from intake symptoms',
    },
  ];

  if (maternalDetected) {
    items.push(
      {
        id: 'maternal-bleeding-red-flag',
        task: 'Assess danger signs: bleeding, dizziness, and blood pressure',
        status: hasBleedingComplaint(patient) || patient.hypertensive ? 'Completed' : 'Pending',
        priority: 'High',
        notes: patient.hypertensive ? 'Hypertension flag present.' : '',
        sourceHint: 'Maternal-risk pattern from assessment context',
      },
      {
        id: 'maternal-referral-readiness',
        task: 'Prepare referral readiness and confirm nearest emergency facility',
        status: 'Pending',
        priority: 'High',
        notes: '',
        sourceHint: 'Maternal-risk workflow (mock, will be LLM-driven)',
      }
    );
  }

  if (tbDetected) {
    items.push(
      {
        id: 'tb-adherence-check',
        task: 'Review TB medication adherence and missed doses',
        status: (patient.currentMedications || []).length > 0 ? 'Completed' : 'Pending',
        priority: 'High',
        notes: '',
        sourceHint: 'TB pattern from assessment context',
      },
      {
        id: 'tb-followup-schedule',
        task: 'Schedule next sputum/follow-up check and update treatment stage',
        status: 'Pending',
        priority: 'Medium',
        notes: '',
        sourceHint: 'TB continuity workflow (mock, will be LLM-driven)',
      }
    );
  }

  if (pesticideDetected) {
    items.push(
      {
        id: 'pesticide-exposure-confirm',
        task: 'Capture chemical exposure details and PPE usage',
        status: patient.chemicalExposure ? 'Completed' : 'Pending',
        priority: 'Medium',
        notes: patient.chemicalExposure || '',
        sourceHint: 'Exposure-risk pattern from assessment context',
      },
      {
        id: 'pesticide-skin-respiratory-check',
        task: 'Check respiratory/skin symptoms and counsel decontamination steps',
        status: 'Pending',
        priority: 'Medium',
        notes: '',
        sourceHint: 'Exposure workflow (mock, will be LLM-driven)',
      }
    );
  }

  if (!maternalDetected && !tbDetected && !pesticideDetected) {
    items.push({
      id: 'general-followup',
      task: 'Complete general risk triage and follow-up scheduling',
      status: 'Pending',
      priority: 'Medium',
      notes: '',
      sourceHint: 'Default workflow (mock, will be LLM-driven)',
    });
  }

  return items;
}

function statusTone(status: ChecklistStatus): string {
  if (status === 'Completed') {
    return 'bg-[#E8F4EE] text-[#1F6B4A] border-[#CDE5D8]';
  }

  return 'bg-[#FFF6E8] text-[#8A5A20] border-[#F3D5A7]';
}

function priorityTone(priority: ChecklistPriority): string {
  if (priority === 'High') return 'bg-[#FFF0ED] text-[#B54708] border-[#F8D3C5]';
  if (priority === 'Medium') return 'bg-[#FFF8E8] text-[#8A6D1F] border-[#F1E3B9]';
  return 'bg-[#EEF4EE] text-[#4B6357] border-[#D5E1D8]';
}

export default function PatientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeTab, setActiveTab] = useState<DetailTab>('clinical');
  const [checklistItems, setChecklistItems] = useState<AssessmentChecklistItem[]>([]);

  useEffect(() => {
    if (!id) return;

    let mounted = true;

    getPatientById(id).then((record) => {
      if (mounted) setPatient(record || null);
    });

    getSessionsByPatient(id)
      .then((records) => {
        if (mounted) setSessions(records);
      })
      .catch(() => {
        if (mounted) setSessions([]);
      });

    return () => {
      mounted = false;
    };
  }, [id]);

  const riskCards = useMemo(() => {
    if (!patient) return [];

    const maternalHigh = patient.isPregnant && (hasBleedingComplaint(patient) || patient.hypertensive);
    const maternalWeeks = patient.pregnancyWeeks || 24;
    const skinConcern = hasSkinComplaint(patient);

    const tbRate = patient.tbPatient
      ? Math.max(50, Math.min(99, 70 + Math.min(4, patient.currentMedications?.length || 1) * 6 + sessions.length * 2))
      : null;

    return [
      {
        key: 'maternal',
        title: t('Maternal Health Risk'),
        value: patient.isPregnant ? (maternalHigh ? t('High Risk (Level 4)') : t('Moderate Watch')) : t('Low Risk'),
        detail: patient.isPregnant ? t('{{value}} Weeks Pregnancy - Checked recently', { value: maternalWeeks }) : t('No active maternal-risk profile'),
        badge: maternalHigh ? 'URGENT' : patient.isPregnant ? 'HIGH RISK' : 'LOW RISK',
        tone: maternalHigh ? 'high' : patient.isPregnant ? 'watch' : 'low',
        icon: Droplets,
      },
      {
        key: 'tb',
        title: t('TB Adherence'),
        value: tbRate ? `${tbRate}%` : t('Not Enrolled'),
        detail: tbRate ? t('Month {{value}} of 6 - Active Treatment', { value: Math.min(6, sessions.length + 1) }) : t('No active TB treatment data'),
        badge: tbRate ? 'COMPLIANT' : 'LOW RISK',
        tone: tbRate ? 'compliant' : 'low',
        icon: Pill,
      },
      {
        key: 'pesticide',
        title: t('Pesticide Exposure'),
        value: patient.pesticideExposure ? t('Elevated') : t('Minimal'),
        detail: patient.pesticideExposure ? t('Exposure pattern identified in field notes') : t('Last screening indicates low concern'),
        badge: patient.pesticideExposure ? 'HIGH RISK' : 'LOW RISK',
        tone: patient.pesticideExposure ? 'high' : 'low',
        icon: Tractor,
      },
      {
        key: 'diabetic-foot-ulcer',
        title: t('Diabetic Foot Ulcer'),
        value: patient.hasFootUlcer ? t('High Risk') : patient.diabetic ? t('Monitoring') : t('Minimal'),
        detail: patient.hasFootUlcer ? t('Ulcer marker present - urgent dressing review') : patient.diabetic ? t('Diabetic history active - weekly foot check advised') : t('No diabetic-foot indicators recorded'),
        badge: patient.hasFootUlcer ? 'HIGH RISK' : patient.diabetic ? 'WATCH' : 'LOW RISK',
        tone: patient.hasFootUlcer ? 'high' : patient.diabetic ? 'watch' : 'low',
        icon: HeartPulse,
      },
      {
        key: 'skin-diseases',
        title: t('Skin Diseases'),
        value: skinConcern ? t('Needs Screening') : t('No Active Signs'),
        detail: skinConcern ? t('Current complaints indicate dermatology review') : t('No dermatological complaints in latest intake'),
        badge: skinConcern ? 'WATCH' : 'LOW RISK',
        tone: skinConcern ? 'watch' : 'low',
        icon: ShieldAlert,
      },
    ];
  }, [patient, sessions, t]);

  const activityItems = useMemo(() => {
    if (!patient) return [];

    const fromSessions = [...sessions]
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .slice(0, 2)
      .map((session, idx) => ({
        id: session.id,
        time: formatDateTime(session.startedAt),
        title: session.primaryConcern || t('Voice consultation completed'),
        detail:
          session.summary ||
          (session.riskFlags?.length > 0 ? t('Flags: {{value}}', { value: session.riskFlags.slice(0, 2).join(', ') }) : t('Clinical notes were saved for review.')),
        tone: idx === 0 ? 'success' : 'neutral',
        icon: MessageSquare,
      }));

    const baseline = [
      {
        id: 'registration',
        time: formatDateTime(patient.registrationDate),
        title: t('Registration completed'),
        detail: t('Initial patient profile and baseline vitals were recorded.'),
        tone: 'warning',
        icon: AlertTriangle,
      },
      {
        id: 'profile',
        time: formatDateTime(patient.lastUpdated),
        title: t('Profile updated'),
        detail: t('Demographics and clinical fields were synchronized.'),
        tone: 'neutral',
        icon: FileText,
      },
    ];

    return [...fromSessions, ...baseline].slice(0, 3);
  }, [patient, sessions, t]);

  useEffect(() => {
    if (!patient) return;
    setChecklistItems(buildChecklist(patient, sessions));
  }, [patient, sessions]);

  const checklistProgress = useMemo(() => {
    if (checklistItems.length === 0) return 0;
    const completed = checklistItems.filter((item) => item.status === 'Completed').length;
    return Math.round((completed / checklistItems.length) * 100);
  }, [checklistItems]);

  const handleChecklistToggle = (itemId: string) => {
    setChecklistItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, status: item.status === 'Completed' ? 'Pending' : 'Completed' }
          : item
      )
    );
  };

  const handleChecklistStatusChange = (itemId: string, status: ChecklistStatus) => {
    setChecklistItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, status } : item)));
  };

  const handleChecklistPriorityChange = (itemId: string, priority: ChecklistPriority) => {
    setChecklistItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, priority } : item)));
  };

  const handleChecklistNotesChange = (itemId: string, notes: string) => {
    setChecklistItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, notes } : item)));
  };

  if (!patient) {
    return (
      <div className="min-h-[60vh] grid place-items-center text-[#5B6962] text-sm">
        {t('Loading patient profile...')}
      </div>
    );
  }

  const detailTabClass = (tab: DetailTab) =>
    cn(
      'px-5 md:px-7 py-3.5 text-sm transition-colors',
      activeTab === tab
        ? 'font-bold text-[#005235] border-b-2 border-[#005235]'
        : 'font-medium text-[#5D6964] hover:text-[#005235]'
    );

  return (
    <div className="-m-4 md:-m-6 min-h-full bg-[#F8FAF6]">
      <main className="max-w-7xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
        <section className="relative bg-white rounded-[20px] p-5 md:p-7 overflow-hidden border border-[#E6ECE8] shadow-[0_12px_24px_rgba(15,23,42,0.04)]">
          <div className="absolute top-0 right-0 w-1/3 h-full opacity-10 bg-gradient-to-l from-[#005235] to-transparent pointer-events-none" />
          <div className="relative z-10 flex flex-col xl:flex-row gap-6 xl:gap-8">
            <div className="relative">
              <div className="w-32 h-32 md:w-40 md:h-40 rounded-2xl overflow-hidden shadow-md border border-[#DDE7E1]">
                <img
                  src={
                    patient.photoPath ||
                    `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(patient.fullName || 'patient')}`
                  }
                  alt={patient.fullName}
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="absolute -bottom-3 -right-3 px-4 py-1.5 rounded-full text-xs font-bold tracking-wide shadow-md bg-[#934B19] text-white">
                {patient.isPregnant || patient.hasFootUlcer ? t('HIGH RISK') : t('LOW RISK')}
              </span>
            </div>

            <div className="flex-1 space-y-4 min-w-0">
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-3xl md:text-5xl font-bold leading-tight text-[#18211D]">{patient.fullName}</h2>
                  <span className="bg-[#1F6B4A] text-[#9EE9BF] px-3 py-1 rounded-lg text-sm font-mono">{toPatientCode(patient.id)}</span>
                </div>
                <div className="flex flex-wrap gap-5 mt-2 text-[#4B5852] font-medium text-sm">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays className="w-4 h-4" />{patient.ageYears || '--'} {t('Years')}</span>
                  <span className="inline-flex items-center gap-1.5 capitalize">
                    <UserRound className="w-4 h-4" />
                    {patient.gender === 'male'
                      ? t('Male')
                      : patient.gender === 'female'
                        ? t('Female')
                        : patient.gender === 'other'
                          ? t('Other')
                          : patient.gender === 'prefer_not_to_say'
                            ? t('Prefer not to say')
                            : t('Not specified')}
                  </span>
                  <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4" />{toLocation(patient)}</span>
                </div>
                <div className="mt-3 text-xs text-[#5F726A] flex flex-wrap gap-3">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" />{t('Registered')}: {new Date(patient.registrationDate).toLocaleDateString()}</span>
                  <span className="inline-flex items-center gap-1.5"><Clock3 className="w-3.5 h-3.5" />{t('Updated')}: {new Date(patient.lastUpdated || patient.registrationDate).toLocaleDateString()}</span>
                </div>
              </div>
            </div>

            <div className="xl:ml-auto flex flex-col sm:flex-row xl:flex-col gap-3 pt-1">
                <Button
                  onClick={() => navigate(`/chat/${patient.id}`)}
                  className="h-11 px-5 rounded-xl bg-[#005235] hover:bg-[#1F6B4A] text-white font-semibold"
                >
                  <Stethoscope className="w-4 h-4 mr-2" />
                  {t('Start New Analysis')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate(`/patient/${patient.id}/edit`)}
                  className="h-11 px-5 rounded-xl bg-[#F3F6F4] border-[#D6E0DA] hover:bg-[#E9EFEB] text-[#2D3733] font-semibold"
                >
                  <SquarePen className="w-4 h-4 mr-2" />
                  {t('Edit Profile')}
                </Button>
                <Button
                  variant="outline"
                  className="h-11 px-5 rounded-xl border border-[#BFC9C0] bg-white hover:bg-[#F2F4F0] text-[#2D3733] font-semibold"
                >
                  <Download className="w-4 h-4 mr-2" />
                  {t('Export Records')}
                </Button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
          <div className="xl:col-span-3 space-y-6">
            <section className="bg-white rounded-[18px] border border-[#E6ECE8] shadow-[0_10px_20px_rgba(15,23,42,0.04)] overflow-hidden">
              <header className="px-5 md:px-6 py-4 border-b border-[#E8EEEA] bg-[#FAFCFB]">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div>
                    <h3 className="text-lg md:text-xl font-bold text-[#15251E] inline-flex items-center gap-2">
                      <ListChecks className="w-5 h-5 text-[#1F6B4A]" />
                      {t('Assessment Checklist')}
                    </h3>
                    <p className="text-sm text-[#5C6C65] mt-1">
                      {t('Dynamic workflow generated from initial assessment context (mock data now, LLM-fed next).')}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#D7E7DE] bg-[#EEF7F1] px-3 py-1 text-xs font-semibold text-[#1F6B4A]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t('{{value}}% completed', { value: checklistProgress })}
                  </div>
                </div>
              </header>

              <div className="px-5 md:px-6 py-4">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead>
                      <tr className="text-left text-[#60706A] border-b border-[#E8EEEA]">
                        <th className="py-3 pr-3 font-semibold">{t('Task / Checkpoint')}</th>
                        <th className="py-3 px-3 font-semibold">{t('Status')}</th>
                        <th className="py-3 px-3 font-semibold">{t('Priority')}</th>
                        <th className="py-3 pl-3 font-semibold">{t('Notes')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {checklistItems.map((item) => (
                        <tr key={item.id} className="border-b border-[#F1F4F2] align-top">
                          <td className="py-3.5 pr-3">
                            <div className="flex items-start gap-3">
                              <input
                                type="checkbox"
                                checked={item.status === 'Completed'}
                                onChange={() => handleChecklistToggle(item.id)}
                                className="mt-1 h-4 w-4 rounded border-[#B8C9C0] accent-[#1F6B4A]"
                                title={t('Toggle completion')}
                                aria-label={t('Toggle completion')}
                              />
                              <div>
                                <p className={cn('font-medium text-[#1C2A25]', item.status === 'Completed' && 'line-through text-[#6E7B76]')}>
                                  {item.task}
                                </p>
                                <p className="text-xs text-[#7B8A84] mt-1">{item.sourceHint}</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <select
                              value={item.status}
                              onChange={(event) => handleChecklistStatusChange(item.id, event.target.value as ChecklistStatus)}
                              className={cn(
                                'h-9 rounded-lg border px-2.5 text-xs font-semibold outline-none',
                                statusTone(item.status)
                              )}
                              title={t('Checklist status')}
                            >
                              <option value="Completed">{t('Completed')}</option>
                              <option value="Pending">{t('Pending')}</option>
                            </select>
                          </td>

                          <td className="py-3.5 px-3">
                            <select
                              value={item.priority}
                              onChange={(event) => handleChecklistPriorityChange(item.id, event.target.value as ChecklistPriority)}
                              className={cn(
                                'h-9 rounded-lg border px-2.5 text-xs font-semibold outline-none',
                                priorityTone(item.priority)
                              )}
                              title={t('Checklist priority')}
                            >
                              <option value="Low">{t('Low')}</option>
                              <option value="Medium">{t('Medium')}</option>
                              <option value="High">{t('High')}</option>
                            </select>
                          </td>

                          <td className="py-3.5 pl-3">
                            <input
                              value={item.notes}
                              onChange={(event) => handleChecklistNotesChange(item.id, event.target.value)}
                              placeholder={t('Optional notes')}
                              className="h-9 w-full rounded-lg border border-[#D9E3DE] bg-white px-3 text-xs text-[#22342C] outline-none focus:ring-2 focus:ring-[#D5E8DD]"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-[18px] shadow-[0_10px_20px_rgba(15,23,42,0.04)] border border-[#E6ECE8] overflow-hidden">
              <div className="flex border-b border-[#E2E7E3] overflow-x-auto">
                <button type="button" onClick={() => setActiveTab('clinical')} className={detailTabClass('clinical')}>
                  {t('Clinical Details')}
                </button>
                <button type="button" onClick={() => setActiveTab('lifestyle')} className={detailTabClass('lifestyle')}>
                  {t('Lifestyle & Environment')}
                </button>
                <button type="button" onClick={() => setActiveTab('family')} className={detailTabClass('family')}>
                  {t('Family Records')}
                </button>
              </div>

              {activeTab === 'clinical' && (
                <div className="p-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                    <div className="space-y-4">
                      <h4 className="text-xs font-bold text-[#005235] uppercase tracking-widest mb-4">{t('Contact Information')}</h4>
                      <div>
                        <span className="text-xs text-[#72807A] uppercase font-semibold">{t('Primary Phone')}</span>
                        <p className="text-base font-medium mt-1">{patient.phone || t('Not provided')}</p>
                      </div>
                      <div>
                        <span className="text-xs text-[#72807A] uppercase font-semibold">{t('Residential Address')}</span>
                        <p className="text-base font-medium mt-1">
                          {[patient.village, patient.taluka, patient.district, patient.state].filter(Boolean).join(', ') || t('Address not available')}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs text-[#72807A] uppercase font-semibold">{t('Closest Landmark')}</span>
                        <p className="text-base font-medium mt-1">{patient.gramPanchayat ? `${patient.gramPanchayat} ${t('Office')}` : t('Not recorded')}</p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h4 className="text-xs font-bold text-[#005235] uppercase tracking-widest mb-4">{t('Medical History')}</h4>

                      {[
                        { label: t('Diabetes History'), value: patient.diabetic },
                        { label: t('Hypertension (BP)'), value: patient.hypertensive },
                        { label: t('Thyroid Issues'), value: patient.chronicConditions?.some((c) => c.toLowerCase().includes('thyroid')) },
                        { label: t('Accessibility (Hospital)'), value: Boolean(patient.village || patient.district), yesLabel: t('CAPABLE'), noLabel: t('LIMITED') },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between py-2 border-b border-[#EDF2EF]">
                          <span className="font-medium">{row.label}</span>
                          <span
                            className={cn(
                              'px-3 py-1 rounded-full text-xs font-bold',
                              row.value ? 'bg-[#CBEAD6] text-[#4F6A5A]' : 'bg-[#ECEEEA] text-[#5E6A64]'
                            )}
                          >
                            {row.value ? row.yesLabel || t('YES') : row.noLabel || t('NO')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-10 p-6 bg-[#F2F4F0] rounded-xl">
                    <h4 className="text-xs font-bold text-[#005235] uppercase tracking-widest mb-4">{t('Lifestyle Factors')}</h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                      <div>
                        <span className="text-xs text-[#72807A]">{t('Cooking Fuel')}</span>
                        <p className="font-semibold mt-1">{formatValue(patient.cookingFuel)}</p>
                      </div>
                      <div>
                        <span className="text-xs text-[#72807A]">{t('Smoking Status')}</span>
                        <p className="font-semibold mt-1">{formatValue(patient.tobaccoUse)}</p>
                      </div>
                      <div>
                        <span className="text-xs text-[#72807A]">{t('Alcohol Use')}</span>
                        <p className="font-semibold mt-1">{formatValue(patient.alcoholUse)}</p>
                      </div>
                      <div>
                        <span className="text-xs text-[#72807A]">{t('Water Source')}</span>
                        <p className="font-semibold mt-1">{formatValue(patient.waterSource)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'lifestyle' && (
                <div className="p-8 space-y-4">
                  <p className="text-sm text-[#4F5A55]">
                    {t('Occupational profile and environmental indicators for this patient.')}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-lg bg-[#F2F4F0]">
                      <p className="text-xs text-[#72807A] uppercase font-semibold">{t('Occupation')}</p>
                      <p className="font-semibold mt-1">{formatValue(patient.occupation)}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-[#F2F4F0]">
                      <p className="text-xs text-[#72807A] uppercase font-semibold">{t('Agricultural Worker')}</p>
                      <p className="font-semibold mt-1">{patient.agriculturalWorker ? t('Yes') : t('No')}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-[#F2F4F0]">
                      <p className="text-xs text-[#72807A] uppercase font-semibold">{t('Pesticide Exposure')}</p>
                      <p className="font-semibold mt-1">{patient.pesticideExposure ? t('Reported') : t('Not reported')}</p>
                    </div>
                    <div className="p-4 rounded-lg bg-[#F2F4F0]">
                      <p className="text-xs text-[#72807A] uppercase font-semibold">{t('Physical Activity')}</p>
                      <p className="font-semibold mt-1">{formatValue(patient.physicalActivity)}</p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'family' && (
                <div className="p-8 space-y-4">
                  {[
                    { label: t('Diabetes'), value: patient.familyHistory?.diabetes },
                    { label: t('Hypertension'), value: patient.familyHistory?.hypertension },
                    { label: t('Tuberculosis'), value: patient.familyHistory?.tuberculosis },
                    { label: t('Heart Disease'), value: patient.familyHistory?.heartDisease },
                    { label: t('Asthma'), value: patient.familyHistory?.asthma },
                    { label: t('Cancer'), value: patient.familyHistory?.cancer },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between items-center p-4 rounded-lg bg-[#F2F4F0]">
                      <span className="font-medium">{row.label}</span>
                      <span
                        className={cn(
                          'px-3 py-1 rounded-full text-xs font-bold',
                          row.value ? 'bg-[#CBEAD6] text-[#4F6A5A]' : 'bg-[#ECEEEA] text-[#5E6A64]'
                        )}
                      >
                        {row.value ? t('PRESENT') : t('NONE')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="xl:col-span-2 space-y-6">
            <section className="space-y-4">
              {riskCards.map((card) => {
                const Icon = card.icon;
                return (
                  <article
                    key={card.key}
                    className={cn(
                      'rounded-[18px] p-5 border shadow-[0_10px_20px_rgba(15,23,42,0.04)]',
                      card.tone === 'high'
                        ? 'bg-[#FFF5EF] border-[#F4D7C8] text-[#7A3E16]'
                        : card.tone === 'compliant'
                          ? 'bg-[#F0F8F3] border-[#D8E8DD] text-[#315B46]'
                          : card.tone === 'watch'
                            ? 'bg-[#FFF8ED] border-[#F1E0C1] text-[#7E622E]'
                            : 'bg-white border-[#E6ECE8] text-[#3F4942]'
                    )}
                  >
                    <div className="flex justify-between items-start">
                      <Icon className="w-6 h-6 opacity-80" />
                      <span
                        className={cn(
                          'text-[10px] px-2 py-1 rounded-full font-bold tracking-widest',
                          card.badge === 'URGENT'
                            ? 'bg-[#934B19] text-white'
                            : card.badge === 'COMPLIANT'
                              ? 'bg-[#1F6B4A] text-white'
                              : card.badge === 'HIGH RISK'
                                ? 'bg-[#7C3E17] text-white'
                              : card.badge === 'WATCH'
                                ? 'bg-[#8A6D1F] text-white'
                                : 'bg-[#E7ECE9] text-[#53635B]'
                        )}
                      >
                        {t(card.badge)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold mt-3">{card.title}</p>
                    <h3 className="text-2xl font-bold mt-1 leading-tight">{card.value}</h3>
                    <p className="text-xs mt-2 font-medium opacity-90">{card.detail}</p>
                  </article>
                );
              })}
            </section>

            <div className="bg-white rounded-[18px] p-6 shadow-[0_10px_20px_rgba(15,23,42,0.04)] border border-[#E6ECE8]">
              <h3 className="text-lg font-bold text-[#1A2521] mb-6 flex items-center justify-between">
                {t('Recent Activity')}
                <button type="button" className="text-[#005235] text-xs font-bold uppercase hover:underline">
                  {t('View All')}
                </button>
              </h3>

              <div className="space-y-7 relative before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-[#E1E6E2]">
                {activityItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.id} className="relative pl-8">
                      <div
                        className={cn(
                          'absolute left-0 top-1.5 w-6 h-6 rounded-full flex items-center justify-center z-10',
                          item.tone === 'success'
                            ? 'bg-[#005235] text-white'
                            : item.tone === 'warning'
                              ? 'bg-[#753401] text-white'
                              : 'bg-[#E1E3DF] text-[#55635D]'
                        )}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-[10px] font-bold text-[#6E7C76] uppercase">{item.time}</span>
                      <p className="text-sm font-bold text-[#17231E] mt-0.5">{item.title}</p>
                      <p className="text-xs text-[#5A6661] mt-1 leading-relaxed">{item.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#005235] text-white rounded-[18px] p-6 relative overflow-hidden">
              <div className="absolute -right-4 -bottom-4 text-7xl opacity-10">
                <HeartPulse className="w-20 h-20" />
              </div>
              <h4 className="font-bold text-lg">{t('Need Medical Intervention?')}</h4>
              <p className="text-xs mt-2 opacity-90 leading-relaxed">
                {t('Quickly connect with the regional supervisor or emergency response team.')}
              </p>
              <Button
                onClick={() => navigate(`/chat/${patient.id}`)}
                className="mt-4 bg-white text-[#005235] hover:bg-[#F2F4F0] px-4 py-2 rounded-lg text-xs font-bold uppercase"
              >
                {t('Contact Unit')}
              </Button>
            </div>

            <div className="bg-white rounded-[16px] p-4 border border-[#EDF2EF] text-xs text-[#5B6962] flex items-center gap-2">
              <Phone className="w-3.5 h-3.5" />
              {t('Emergency contact uses saved patient phone records when available.')}
            </div>
          </aside>
        </section>

        <section className="rounded-[16px] border border-[#E7ECE9] bg-white px-4 py-3 text-xs text-[#5F726A] flex flex-wrap gap-3 shadow-[0_6px_14px_rgba(15,23,42,0.03)]">
          <span className="inline-flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" />{t('Registered')}: {new Date(patient.registrationDate).toLocaleDateString()}</span>
          <span className="inline-flex items-center gap-1.5"><Clock3 className="w-3.5 h-3.5" />{t('Updated')}: {new Date(patient.lastUpdated || patient.registrationDate).toLocaleDateString()}</span>
          <span className="inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{toLocation(patient)}</span>
        </section>
      </main>
    </div>
  );
}