import { ChatSession, Patient } from '@/types';
import { getDB, getPatientsByWorker } from '@/services/idb';

export type TrendDirection = 'up' | 'down' | 'flat';

export interface KpiMetric {
  label: string;
  value: number;
  suffix?: string;
  trendValue: number;
  trendDirection: TrendDirection;
  highlight?: boolean;
}

export interface DailyGrowthPoint {
  dayLabel: string;
  isoDate: string;
  newPatients: number;
  followUps: number;
  isToday: boolean;
}

export interface ChartSlice {
  name: string;
  value: number;
  color: string;
}

export interface VillageCasePoint {
  village: string;
  count: number;
}

export interface UrgentActionCase {
  id: string;
  patientName: string;
  condition: string;
  risk: 'high' | 'medium';
  actionRoute: string;
}

export interface FollowUpCompliance {
  completed: number;
  missed: number;
  pending: number;
}

export interface MixBreakdown {
  ageGroups: Array<{ name: string; value: number }>;
  riskSegments: Array<{ name: string; value: number }>;
}

export interface DashboardAnalytics {
  kpis: {
    totalActivePatients: KpiMetric;
    highRiskPercent: KpiMetric;
    newRegistrationsWeek: KpiMetric;
    criticalAlerts24h: KpiMetric;
  };
  growthTrend: DailyGrowthPoint[];
  riskDistribution: ChartSlice[];
  diseaseDistribution: ChartSlice[];
  followUpCompliance: FollowUpCompliance;
  villageCases: VillageCasePoint[];
  urgentCases: UrgentActionCase[];
  aiInsights: string[];
  patientMix: MixBreakdown;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfWeek(date: Date): Date {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  const mondayOffset = (value.getDay() + 6) % 7;
  value.setDate(value.getDate() - mondayOffset);
  return value;
}

function startOfDay(date: Date): Date {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function parseDate(value?: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getMostRecentTouch(patient: Patient, sessions: ChatSession[]): Date {
  const candidates: Date[] = [];
  const regDate = parseDate(patient.registrationDate);
  const updatedDate = parseDate(patient.lastUpdated);
  const visitDate = parseDate(patient.lastVisitDate);

  if (regDate) candidates.push(regDate);
  if (updatedDate) candidates.push(updatedDate);
  if (visitDate) candidates.push(visitDate);

  for (const session of sessions) {
    const started = parseDate(session.startedAt);
    const ended = parseDate(session.endedAt);
    if (started) candidates.push(started);
    if (ended) candidates.push(ended);
  }

  return candidates.sort((a, b) => b.getTime() - a.getTime())[0] || new Date(0);
}

function includesAny(text: string, needles: string[]): boolean {
  return needles.some((needle) => text.includes(needle));
}

function hasBleedingSignal(patient: Patient): boolean {
  const complaintText = (patient.chiefComplaints || []).join(' ').toLowerCase();
  return includesAny(complaintText, ['bleed', 'hemorrhage']);
}

function hasSkinSignal(patient: Patient): boolean {
  const complaintText = (patient.chiefComplaints || []).join(' ').toLowerCase();
  return patient.hasFootUlcer || includesAny(complaintText, ['skin', 'rash', 'ulcer', 'wound', 'infection']);
}

function getRiskCategory(patient: Patient, latestSession?: ChatSession): 'high' | 'medium' | 'low' {
  const sessionRisk = latestSession?.overallRiskLevel;
  const dangerPregnancy = patient.isPregnant && (hasBleedingSignal(patient) || patient.hypertensive);

  if (sessionRisk === 'critical' || sessionRisk === 'high' || patient.hasFootUlcer || dangerPregnancy) {
    return 'high';
  }

  if (
    sessionRisk === 'medium' ||
    patient.tbPatient ||
    patient.diabetic ||
    patient.hypertensive ||
    patient.pesticideExposure ||
    (patient.chiefComplaints?.length || 0) >= 2
  ) {
    return 'medium';
  }

  return 'low';
}

function classifyTrend(value: number): TrendDirection {
  if (value > 0) return 'up';
  if (value < 0) return 'down';
  return 'flat';
}

function formatDayLabel(date: Date): string {
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function buildLastDaysTrend(patients: Patient[], sessions: ChatSession[], days: number): DailyGrowthPoint[] {
  const today = startOfDay(new Date());

  const points: DailyGrowthPoint[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const start = new Date(today);
    start.setDate(start.getDate() - i);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    const newPatients = patients.filter((patient) => {
      const registration = parseDate(patient.registrationDate);
      return registration ? registration >= start && registration < end : false;
    }).length;

    const followUps = sessions.filter((session) => {
      const started = parseDate(session.startedAt);
      return started ? started >= start && started < end : false;
    }).length;

    points.push({
      dayLabel: formatDayLabel(start),
      isoDate: start.toISOString().slice(0, 10),
      newPatients,
      followUps,
      isToday: i === 0,
    });
  }

  return points;
}

function computeTbAdherence(tbPatients: Patient[], sessionsByPatient: Map<string, ChatSession[]>, now: Date): { rate: number; weekDelta: number } {
  if (tbPatients.length === 0) {
    return { rate: 100, weekDelta: 0 };
  }

  const cutoffThisWeek = now.getTime() - 7 * DAY_MS;
  const cutoffPrevWeek = now.getTime() - 14 * DAY_MS;

  let thisWeekCompliant = 0;
  let prevWeekCompliant = 0;

  for (const patient of tbPatients) {
    const sessions = sessionsByPatient.get(patient.id) || [];
    const sorted = [...sessions].sort((a, b) => (parseDate(b.startedAt)?.getTime() || 0) - (parseDate(a.startedAt)?.getTime() || 0));
    const latestSessionDate = parseDate(sorted[0]?.startedAt)?.getTime() || 0;

    const hasMedication = (patient.currentMedications?.length || 0) > 0;
    const compliantNow = hasMedication || latestSessionDate >= cutoffThisWeek;
    const compliantPrev = hasMedication || latestSessionDate >= cutoffPrevWeek;

    if (compliantNow) thisWeekCompliant += 1;
    if (compliantPrev) prevWeekCompliant += 1;
  }

  const thisRate = Math.round((thisWeekCompliant / tbPatients.length) * 100);
  const prevRate = Math.round((prevWeekCompliant / tbPatients.length) * 100);

  return { rate: thisRate, weekDelta: thisRate - prevRate };
}

export async function getDashboardAnalytics(workerId: string): Promise<DashboardAnalytics> {
  const [patients, db] = await Promise.all([getPatientsByWorker(workerId), getDB()]);
  const allSessions = await db.getAll('chat_sessions');
  const sessions = allSessions.filter((session) => session.ashaWorkerId === workerId);

  const sessionsByPatient = new Map<string, ChatSession[]>();
  for (const session of sessions) {
    const existing = sessionsByPatient.get(session.patientId) || [];
    existing.push(session);
    sessionsByPatient.set(session.patientId, existing);
  }

  const now = new Date();
  const nowMs = now.getTime();
  const currentWeekStart = startOfWeek(now);
  const previousWeekStart = new Date(currentWeekStart);
  previousWeekStart.setDate(previousWeekStart.getDate() - 7);

  const activePatients = patients.filter((patient) => patient.status !== 'deceased');

  const riskByPatient = new Map<string, 'high' | 'medium' | 'low'>();
  for (const patient of activePatients) {
    const latestSession = (sessionsByPatient.get(patient.id) || []).sort((a, b) => (parseDate(b.startedAt)?.getTime() || 0) - (parseDate(a.startedAt)?.getTime() || 0))[0];
    riskByPatient.set(patient.id, getRiskCategory(patient, latestSession));
  }

  const highRiskCount = [...riskByPatient.values()].filter((risk) => risk === 'high').length;
  const mediumRiskCount = [...riskByPatient.values()].filter((risk) => risk === 'medium').length;
  const lowRiskCount = [...riskByPatient.values()].filter((risk) => risk === 'low').length;

  const highRiskPercent = activePatients.length > 0 ? Math.round((highRiskCount / activePatients.length) * 100) : 0;

  const highRiskRecentWindow = activePatients.filter((patient) => {
    if (riskByPatient.get(patient.id) !== 'high') return false;
    const touchTime = getMostRecentTouch(patient, sessionsByPatient.get(patient.id) || []).getTime();
    return nowMs - touchTime <= 7 * DAY_MS;
  }).length;

  const highRiskPreviousWindow = activePatients.filter((patient) => {
    if (riskByPatient.get(patient.id) !== 'high') return false;
    const touchTime = getMostRecentTouch(patient, sessionsByPatient.get(patient.id) || []).getTime();
    return nowMs - touchTime > 7 * DAY_MS && nowMs - touchTime <= 14 * DAY_MS;
  }).length;

  const thisWeekRegistrations = activePatients.filter((patient) => {
    const registration = parseDate(patient.registrationDate);
    return registration ? registration >= currentWeekStart : false;
  }).length;

  const previousWeekRegistrations = activePatients.filter((patient) => {
    const registration = parseDate(patient.registrationDate);
    return registration ? registration >= previousWeekStart && registration < currentWeekStart : false;
  }).length;

  const alertsNow24h = activePatients.filter((patient) => {
    const touchTime = getMostRecentTouch(patient, sessionsByPatient.get(patient.id) || []).getTime();
    const recentAlert = nowMs - touchTime <= DAY_MS;
    return recentAlert && riskByPatient.get(patient.id) === 'high';
  }).length;

  const alertsPrev24h = activePatients.filter((patient) => {
    const touchTime = getMostRecentTouch(patient, sessionsByPatient.get(patient.id) || []).getTime();
    const inPreviousWindow = touchTime > nowMs - 2 * DAY_MS && touchTime <= nowMs - DAY_MS;
    return inPreviousWindow && riskByPatient.get(patient.id) === 'high';
  }).length;

  const followUpCompleted = sessions.filter((session) => Boolean(session.endedAt)).length;
  const followUpPending = sessions.filter((session) => !session.endedAt).length;
  const followUpMissed = activePatients.filter((patient) => {
    const lastTouch = getMostRecentTouch(patient, sessionsByPatient.get(patient.id) || []);
    return nowMs - lastTouch.getTime() > 21 * DAY_MS;
  }).length;

  const tbPatients = activePatients.filter((patient) => patient.tbPatient);
  const tbAdherence = computeTbAdherence(tbPatients, sessionsByPatient, now);

  const growthTrend = buildLastDaysTrend(activePatients, sessions, 10);

  const diseaseCovered = new Set<string>();
  const maternalHemorrhage = activePatients.filter((patient) => patient.isPregnant && hasBleedingSignal(patient));
  maternalHemorrhage.forEach((patient) => diseaseCovered.add(patient.id));

  const tbCases = activePatients.filter((patient) => patient.tbPatient);
  tbCases.forEach((patient) => diseaseCovered.add(patient.id));

  const diabeticCases = activePatients.filter((patient) => patient.diabetic);
  diabeticCases.forEach((patient) => diseaseCovered.add(patient.id));

  const skinCases = activePatients.filter((patient) => hasSkinSignal(patient));
  skinCases.forEach((patient) => diseaseCovered.add(patient.id));

  const othersCount = Math.max(0, activePatients.length - diseaseCovered.size);

  const diseaseDistribution: ChartSlice[] = [
    { name: 'Maternal Hemorrhage', value: maternalHemorrhage.length, color: '#A8431D' },
    { name: 'TB', value: tbCases.length, color: '#176B4D' },
    { name: 'Diabetes', value: diabeticCases.length, color: '#0E7490' },
    { name: 'Skin Disease', value: skinCases.length, color: '#3B7D3F' },
    { name: 'Others', value: othersCount, color: '#475467' },
  ].sort((a, b) => b.value - a.value);

  const villageMap = new Map<string, number>();
  for (const patient of activePatients) {
    const key = patient.village || patient.gramPanchayat || patient.taluka || patient.district || 'Unknown Area';
    villageMap.set(key, (villageMap.get(key) || 0) + 1);
  }

  const villageCases = [...villageMap.entries()]
    .map(([village, count]) => ({ village, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const urgentCases: UrgentActionCase[] = [];
  for (const patient of activePatients) {
    const sessionsForPatient = sessionsByPatient.get(patient.id) || [];
    const mostRecentTouch = getMostRecentTouch(patient, sessionsForPatient);
    const daysSinceTouch = Math.floor((nowMs - mostRecentTouch.getTime()) / DAY_MS);

    if (patient.isPregnant && hasBleedingSignal(patient)) {
      urgentCases.push({
        id: `${patient.id}-preg`,
        patientName: patient.fullName,
        condition: 'High-risk pregnancy with bleeding symptoms',
        risk: 'high',
        actionRoute: `/chat/${patient.id}`,
      });
      continue;
    }

    if (patient.tbPatient && daysSinceTouch > 10) {
      urgentCases.push({
        id: `${patient.id}-tb`,
        patientName: patient.fullName,
        condition: `Missed TB follow-up for ${daysSinceTouch} days`,
        risk: 'high',
        actionRoute: `/chat/${patient.id}`,
      });
      continue;
    }

    if (riskByPatient.get(patient.id) === 'high' && daysSinceTouch > 7) {
      urgentCases.push({
        id: `${patient.id}-critical`,
        patientName: patient.fullName,
        condition: 'Critical alert requires rapid review',
        risk: 'medium',
        actionRoute: `/patient/${patient.id}`,
      });
    }
  }

  const ageGroups = {
    under18: activePatients.filter((patient) => (patient.ageYears || 0) < 18).length,
    from18to40: activePatients.filter((patient) => {
      const age = patient.ageYears || 0;
      return age >= 18 && age <= 40;
    }).length,
    above40: activePatients.filter((patient) => (patient.ageYears || 0) > 40).length,
  };

  const aiInsights: string[] = [];
  aiInsights.push(
    `TB adherence is ${tbAdherence.rate}% this week (${tbAdherence.weekDelta >= 0 ? '+' : ''}${tbAdherence.weekDelta}% vs previous week).`
  );

  const highRiskPregnancies = activePatients.filter((patient) => patient.isPregnant && riskByPatient.get(patient.id) === 'high').length;
  aiInsights.push(`${highRiskPregnancies} high-risk pregnancies currently require urgent monitoring.`);

  if (villageCases[0]) {
    aiInsights.push(`${villageCases[0].village} has the highest active case load (${villageCases[0].count} cases).`);
  } else {
    aiInsights.push('Village-level case distribution will appear as records are added.');
  }

  return {
    kpis: {
      totalActivePatients: {
        label: 'Total Active Patients',
        value: activePatients.length,
        trendValue: thisWeekRegistrations - previousWeekRegistrations,
        trendDirection: classifyTrend(thisWeekRegistrations - previousWeekRegistrations),
      },
      highRiskPercent: {
        label: 'High Risk Patients',
        value: highRiskPercent,
        suffix: '%',
        trendValue: highRiskRecentWindow - highRiskPreviousWindow,
        trendDirection: classifyTrend(highRiskRecentWindow - highRiskPreviousWindow),
        highlight: true,
      },
      newRegistrationsWeek: {
        label: 'New Registrations (This Week)',
        value: thisWeekRegistrations,
        trendValue: thisWeekRegistrations - previousWeekRegistrations,
        trendDirection: classifyTrend(thisWeekRegistrations - previousWeekRegistrations),
      },
      criticalAlerts24h: {
        label: 'Critical Alerts (Last 24h)',
        value: alertsNow24h,
        trendValue: alertsNow24h - alertsPrev24h,
        trendDirection: classifyTrend(alertsNow24h - alertsPrev24h),
      },
    },
    growthTrend,
    riskDistribution: [
      { name: 'High Risk', value: highRiskCount, color: '#B54708' },
      { name: 'Medium Risk', value: mediumRiskCount, color: '#A36E10' },
      { name: 'Low Risk', value: lowRiskCount, color: '#1F6B4A' },
    ],
    diseaseDistribution,
    followUpCompliance: {
      completed: followUpCompleted,
      missed: followUpMissed,
      pending: followUpPending,
    },
    villageCases,
    urgentCases: urgentCases.slice(0, 6),
    aiInsights,
    patientMix: {
      ageGroups: [
        { name: '0-18', value: ageGroups.under18 },
        { name: '18-40', value: ageGroups.from18to40 },
        { name: '40+', value: ageGroups.above40 },
      ],
      riskSegments: [
        { name: 'High', value: highRiskCount },
        { name: 'Medium', value: mediumRiskCount },
        { name: 'Low', value: lowRiskCount },
      ],
    },
  };
}
