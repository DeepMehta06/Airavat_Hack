import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/services/auth.context';
import { Button } from '@/components/ui/button';
import {
  BellRing,
  Droplets,
  Footprints,
  MapPinned,
  Pill,
  PlusCircle,
  ShieldAlert,
  Stethoscope,
  Tractor,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';
import {
  DashboardAnalytics,
  KpiMetric,
  getDashboardAnalytics,
} from '@/services/dashboard.analytics';
import { useI18n } from '@/i18n';

const CHART_TEXT = '#334155';
const CHART_GRID = '#D7DFD9';

type HealthCardTone = 'high' | 'watch' | 'good' | 'stable';

type HealthStatusCard = {
  key: string;
  title: string;
  status: string;
  detail: string;
  badge: string;
  tone: HealthCardTone;
  icon: React.ReactNode;
};

const healthCardToneClasses: Record<HealthCardTone, string> = {
  high: 'bg-[#FFF3ED] border-[#F3D6C8] text-[#7A3E16]',
  watch: 'bg-[#FFF9EF] border-[#EFDDB8] text-[#6E5627]',
  good: 'bg-[#EFF8F2] border-[#D2E7D9] text-[#255B42]',
  stable: 'bg-white border-[#DEE7E1] text-[#3F4B45]',
};

function widthClassFromPercent(percent: number): string {
  if (percent <= 0) return 'w-0';
  if (percent <= 10) return 'w-[10%]';
  if (percent <= 20) return 'w-[20%]';
  if (percent <= 30) return 'w-[30%]';
  if (percent <= 40) return 'w-[40%]';
  if (percent <= 50) return 'w-1/2';
  if (percent <= 60) return 'w-[60%]';
  if (percent <= 70) return 'w-[70%]';
  if (percent <= 80) return 'w-[80%]';
  if (percent <= 90) return 'w-[90%]';
  return 'w-full';
}

function shortDiseaseName(name: string): string {
  if (name === 'Maternal Hemorrhage') return 'Maternal';
  if (name === 'Skin Disease') return 'Skin';
  return name;
}

function KpiCard({
  metric,
  icon,
  toneClass,
}: {
  metric: KpiMetric;
  icon: React.ReactNode;
  toneClass: string;
}) {
  const trendSymbol = metric.trendDirection === 'up' ? '↑' : metric.trendDirection === 'down' ? '↓' : '→';
  const trendClass =
    metric.trendDirection === 'up'
      ? 'text-[#166534]'
      : metric.trendDirection === 'down'
        ? 'text-[#B42318]'
        : 'text-[#64748B]';

  return (
    <article
      className={cn(
        'rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_26px_rgba(15,23,42,0.08)]',
        metric.highlight && 'ring-1 ring-[#FAD9C7]'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs uppercase tracking-[0.14em] text-[#667085] font-semibold">{metric.label}</p>
        <div className={cn('w-9 h-9 rounded-xl border grid place-items-center shadow-sm', toneClass)}>{icon}</div>
      </div>

      <div className="mt-3 flex items-end gap-2">
        <h3 className="text-3xl font-extrabold tracking-tight text-[#111827]">
          {metric.value.toLocaleString()}
          {metric.suffix || ''}
        </h3>
      </div>

      <div className="mt-3 flex items-center justify-start">
        <span className={cn('inline-flex items-center gap-1 text-[11px] font-semibold', trendClass)}>
          {trendSymbol} {Math.abs(metric.trendValue).toLocaleString()}
        </span>
      </div>
    </article>
  );
}

function Panel({
  title,
  subtitle,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-[#E5E7EB] bg-white p-4 md:p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition-all duration-300 hover:shadow-[0_12px_26px_rgba(15,23,42,0.07)]',
        className
      )}
    >
      <header className="mb-4">
        <h3 className="text-lg font-bold text-[#111827] tracking-tight">{title}</h3>
        {subtitle && <p className="text-sm text-[#667085] mt-1">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function HealthStatusCardTile({ card }: { card: HealthStatusCard }) {
  return (
    <article
      className={cn(
        'rounded-2xl border p-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_22px_rgba(15,23,42,0.08)]',
        healthCardToneClasses[card.tone]
      )}
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="w-8 h-8 rounded-lg bg-white/60 border border-white/50 grid place-items-center">{card.icon}</div>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-[0.12em] uppercase bg-white/80 border border-white/70 text-[#334155]">
          {card.badge}
        </span>
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] opacity-80">{card.title}</p>
      <p className="text-xl font-extrabold tracking-tight mt-1">{card.status}</p>
      <p className="text-xs font-medium opacity-85 mt-2 leading-relaxed">{card.detail}</p>
    </article>
  );
}

export default function Dashboard() {
  const { profile: user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function load() {
      if (!user?.id) {
        if (mounted) {
          setAnalytics(null);
          setIsLoading(false);
        }
        return;
      }

      setIsLoading(true);
      try {
        const data = await getDashboardAnalytics(user.id);
        if (mounted) {
          setAnalytics(data);
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    load();
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const kpiCards = useMemo(() => {
    if (!analytics) return [];

    return [
      {
        metric: { ...analytics.kpis.totalActivePatients, label: t(analytics.kpis.totalActivePatients.label) },
        icon: <Users className="w-4 h-4" />,
        toneClass: 'bg-[#EEF7F1] border-[#D8E9DF] text-[#1F6B4A]',
      },
      {
        metric: { ...analytics.kpis.highRiskPercent, label: t(analytics.kpis.highRiskPercent.label) },
        icon: <ShieldAlert className="w-4 h-4" />,
        toneClass: 'bg-[#FFF1E8] border-[#FAD9C7] text-[#B54708]',
      },
      {
        metric: { ...analytics.kpis.newRegistrationsWeek, label: t(analytics.kpis.newRegistrationsWeek.label) },
        icon: <PlusCircle className="w-4 h-4" />,
        toneClass: 'bg-[#F2F4FF] border-[#DFE4FB] text-[#4451A8]',
      },
      {
        metric: { ...analytics.kpis.criticalAlerts24h, label: t(analytics.kpis.criticalAlerts24h.label) },
        icon: <BellRing className="w-4 h-4" />,
        toneClass: 'bg-[#FEF3F2] border-[#F7D5D2] text-[#B42318]',
      },
    ];
  }, [analytics, t]);

  const currentDayLabel = analytics?.growthTrend.find((point) => point.isToday)?.dayLabel;

  const localizedRiskDistribution = useMemo(
    () => (analytics?.riskDistribution || []).map((entry) => ({ ...entry, name: t(entry.name) })),
    [analytics?.riskDistribution, t]
  );

  const localizedDiseaseDistribution = useMemo(
    () => (analytics?.diseaseDistribution || []).map((entry) => ({ ...entry, name: t(entry.name) })),
    [analytics?.diseaseDistribution, t]
  );

  const healthStatusCards = useMemo<HealthStatusCard[]>(() => {
    if (!analytics) return [];

    const diseaseCounts = new Map(analytics.diseaseDistribution.map((entry) => [entry.name, entry.value]));
    const maternalCount = diseaseCounts.get('Maternal Hemorrhage') || 0;
    const tbCount = diseaseCounts.get('TB') || 0;
    const diabetesCount = diseaseCounts.get('Diabetes') || 0;
    const skinCount = diseaseCounts.get('Skin Disease') || 0;

    const pesticideCount = analytics.urgentCases.filter((entry) => entry.condition.toLowerCase().includes('pestic')).length;

    const followUpTotal =
      analytics.followUpCompliance.completed +
      analytics.followUpCompliance.missed +
      analytics.followUpCompliance.pending;
    const tbAdherencePercent = followUpTotal > 0 ? Math.round((analytics.followUpCompliance.completed / followUpTotal) * 100) : 0;

    return [
      {
        key: 'maternal-health-risk',
        title: t('Maternal Health Risk'),
        status: maternalCount > 0 ? (analytics.kpis.highRiskPercent.value >= 20 ? t('High Risk') : t('Watch')) : t('Low Risk'),
        detail:
          maternalCount > 0
            ? t('{{value}} active maternal-risk cases', { value: maternalCount })
            : t('No active maternal-risk profile'),
        badge: maternalCount > 0 ? t('HIGH RISK') : t('LOW RISK'),
        tone: maternalCount > 0 ? 'high' : 'stable',
        icon: <Droplets className="w-4 h-4" />,
      },
      {
        key: 'tb-adherence',
        title: t('TB Adherence'),
        status: tbCount > 0 ? `${tbAdherencePercent}%` : t('Not Enrolled'),
        detail: tbCount > 0 ? t('{{value}} active TB cases under follow-up', { value: tbCount }) : t('No active TB treatment data'),
        badge:
          tbCount === 0
            ? t('LOW RISK')
            : tbAdherencePercent >= 75
              ? t('COMPLIANT')
              : tbAdherencePercent >= 50
                ? t('WATCH')
                : t('HIGH RISK'),
        tone: tbCount === 0 ? 'stable' : tbAdherencePercent >= 75 ? 'good' : tbAdherencePercent >= 50 ? 'watch' : 'high',
        icon: <Pill className="w-4 h-4" />,
      },
      {
        key: 'pesticide-exposure',
        title: t('Pesticide Exposure'),
        status: pesticideCount > 0 ? t('Elevated') : t('Minimal'),
        detail:
          pesticideCount > 0
            ? t('{{value}} urgent exposure-linked cases', { value: pesticideCount })
            : t('No recent high-priority exposure alert'),
        badge: pesticideCount > 0 ? t('HIGH RISK') : t('LOW RISK'),
        tone: pesticideCount > 0 ? 'high' : 'stable',
        icon: <Tractor className="w-4 h-4" />,
      },
      {
        key: 'diabetic-foot-ulcer',
        title: t('Diabetic Foot Ulcer'),
        status: diabetesCount > 0 ? t('Monitoring') : t('Minimal'),
        detail:
          diabetesCount > 0
            ? t('{{value}} diabetic cases need periodic foot checks', { value: diabetesCount })
            : t('No diabetic-foot indicators recorded'),
        badge: diabetesCount > 0 ? t('WATCH') : t('LOW RISK'),
        tone: diabetesCount > 0 ? 'watch' : 'stable',
        icon: <Footprints className="w-4 h-4" />,
      },
      {
        key: 'skin-diseases',
        title: t('Skin Diseases'),
        status: skinCount > 0 ? t('Needs Screening') : t('No Active Signs'),
        detail:
          skinCount > 0
            ? t('{{value}} suspected dermatological cases', { value: skinCount })
            : t('No active dermatological complaint in current data'),
        badge: skinCount > 0 ? t('WATCH') : t('LOW RISK'),
        tone: skinCount > 0 ? 'watch' : 'stable',
        icon: <ShieldAlert className="w-4 h-4" />,
      },
    ];
  }, [analytics, t]);

  const complianceTotal = analytics
    ? Math.max(
        1,
        analytics.followUpCompliance.completed +
          analytics.followUpCompliance.missed +
          analytics.followUpCompliance.pending
      )
    : 1;

  const tooltipStyle = {
    borderRadius: 12,
    border: '1px solid #E5E7EB',
    backgroundColor: '#FFFFFF',
    boxShadow: '0 12px 24px rgba(15, 23, 42, 0.08)',
  } as const;

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto space-y-4 md:space-y-5">
        <div className="h-52 rounded-3xl border border-[#E5E7EB] bg-gradient-to-r from-[#F8F5EE] to-[#FFFFFF] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl border border-[#E5E7EB] bg-white animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="max-w-7xl mx-auto rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-[#667085]">
        {t('Dashboard data unavailable. Please try again.')}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4 md:space-y-5">
      <section className="relative overflow-hidden rounded-3xl border border-[#D4E3DA] bg-gradient-to-br from-[#DEEFE6] via-[#EAF5EF] to-[#F6FBF8] px-6 py-8 md:px-8 shadow-[0_12px_30px_rgba(15,23,42,0.06)]">
        <div className="absolute -top-24 -right-12 h-64 w-64 rounded-full bg-[#EEF6F1] blur-3xl" />
        <div className="absolute -bottom-20 -left-10 h-60 w-60 rounded-full bg-[#F8EEE1] blur-3xl" />

        <div className="relative z-10 max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#BFDACA] bg-[#DCEFE4] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#13573B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1F6B4A]" />
            {t('Welcome Back')}
          </span>

          <h1 className="mt-4 text-3xl md:text-4xl font-extrabold tracking-tight text-[#111827]">
            {t('Welcome back, {{name}}', { name: user?.name || t('Community Health Worker') })}
          </h1>
          <p className="text-[#4B5563] md:text-lg mt-2 mb-6">
            {t('Your intelligent command center for monitoring risk, improving adherence, and prioritizing field action.')}
          </p>

          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => navigate('/chat')}
              className="h-11 rounded-xl border border-[#CFE2D6] bg-[#E7F3EC] text-[#1F6B4A] hover:bg-[#DBEDE2] px-6 font-semibold"
            >
              <Stethoscope className="w-4 h-4 mr-2" />
              {t('Start AI Consultation')}
            </Button>
            <Button
              onClick={() => navigate('/patient/new')}
              variant="outline"
              className="h-11 rounded-xl border-[#E5E7EB] bg-white text-[#334155] hover:bg-[#F8FAFC] px-6 font-semibold"
            >
              <PlusCircle className="w-4 h-4 mr-2" />
              {t('Register New Patient')}
            </Button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((entry) => (
          <KpiCard
            key={entry.metric.label}
            metric={entry.metric}
            icon={entry.icon}
            toneClass={entry.toneClass}
          />
        ))}
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        {healthStatusCards.map((card) => (
          <HealthStatusCardTile key={card.key} card={card} />
        ))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5">
          <Panel
            title={t('Patient Growth Trend')}
            subtitle={t('Last 10 days of new registrations and follow-up activity')}
            className="h-full"
          >
            <div className="h-[205px] md:h-[225px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.growthTrend} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="4 4" stroke={CHART_GRID} />
                  <XAxis dataKey="dayLabel" tickLine={false} axisLine={false} tick={{ fill: CHART_TEXT, fontSize: 11 }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: CHART_TEXT, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: '#111827', fontWeight: 600 }} />
                  {currentDayLabel && (
                    <ReferenceLine
                      x={currentDayLabel}
                      stroke="#1F6B4A"
                      strokeDasharray="4 4"
                      label={{ value: t('Today'), position: 'insideTopRight', fill: '#1F6B4A', fontSize: 10 }}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="newPatients"
                    name={t('New Patients')}
                    stroke="#5A8F76"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#5A8F76', stroke: '#FFFFFF', strokeWidth: 2 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="followUps"
                    name={t('Follow-ups')}
                    stroke="#A37453"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#A37453', stroke: '#FFFFFF', strokeWidth: 2 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <div className="lg:col-span-7">
          <Panel title={t('Risk Distribution')} subtitle={t('Current patient risk stratification')} className="h-full">
            <div className="h-[235px] md:h-[265px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={localizedRiskDistribution}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={96}
                    paddingAngle={3}
                  >
                    {localizedRiskDistribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ color: CHART_TEXT, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 items-stretch">
        <Panel title={t('Disease Distribution')} subtitle={t('Case volume by condition for planning and prioritization')} className="h-full">
          <div className="h-[190px] md:h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={localizedDiseaseDistribution} margin={{ top: 6, right: 8, left: -8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="4 4" stroke={CHART_GRID} vertical={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: CHART_TEXT, fontSize: 11 }} />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={52}
                  tickFormatter={shortDiseaseName}
                  tick={{ fill: CHART_TEXT, fontSize: 11 }}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={40}>
                  {localizedDiseaseDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8">
          <Panel title={t('Immediate Attention Required')} subtitle={t('Priority cases needing fast intervention')} className="h-full">
            <div className="space-y-3">
              {analytics.urgentCases.length === 0 && (
                <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs text-[#667085]">
                  {t('No urgent cases at the moment')}
                </div>
              )}

              {analytics.urgentCases.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FCFCFB] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-sm"
                >
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-[#111827]">{entry.patientName}</h4>
                      <p className="text-sm text-[#6B7280] mt-0.5">{entry.condition}</p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          'text-xs px-2.5 py-1 rounded-full font-semibold border',
                          entry.risk === 'high'
                            ? 'bg-[#FFF1E8] text-[#B54708] border-[#FAD9C7]'
                            : 'bg-[#FEF8D9] text-[#8A6D1F] border-[#F6E8AA]'
                        )}
                      >
                        {entry.risk === 'high' ? t('HIGH RISK') : t('MEDIUM RISK')}
                      </span>
                      <Button
                        onClick={() => navigate(entry.actionRoute)}
                        className="h-9 rounded-lg border border-[#CFE2D6] bg-[#E7F3EC] text-[#1F6B4A] hover:bg-[#DBEDE2]"
                      >
                        {t('Take Action')}
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Panel>
        </div>

        <div className="xl:col-span-4 grid grid-cols-1 gap-4 h-full">
          <Panel title={t('Top 5 Villages with Highest Cases')} subtitle={t('Geographic concentration of active patient records')} className="h-full">
            <div className="space-y-3">
              {analytics.villageCases.length === 0 && (
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-sm text-[#667085]">
                  {t('No geographic case data yet.')}
                </div>
              )}
              {analytics.villageCases.map((entry, index) => {
                const max = Math.max(1, analytics.villageCases[0]?.count || 1);
                const width = Math.round((entry.count / max) * 100);
                return (
                  <article key={entry.village} className="rounded-xl bg-[#FCFCFB] border border-[#E5E7EB] p-3.5">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-sm font-semibold text-[#1F2937] inline-flex items-center gap-2">
                        <MapPinned className="w-4 h-4 text-[#1F6B4A]" />
                        {index + 1}. {entry.village}
                      </p>
                      <span className="text-sm font-bold text-[#111827]">{entry.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EEF2F0] overflow-hidden">
                      <div className={cn('h-full rounded-full bg-[#DDE6E1]', widthClassFromPercent(width))} />
                    </div>
                  </article>
                );
              })}
            </div>
          </Panel>

          <Panel title={t('Patient Mix')} subtitle={t('Demographic and risk segmentation')} className="h-full">
            <div className="space-y-4">
              <div className="space-y-2.5">
                <p className="text-xs text-[#667085] font-semibold uppercase tracking-wider">{t('Age Groups')}</p>
                {analytics.patientMix.ageGroups.map((group) => {
                  const max = Math.max(1, ...analytics.patientMix.ageGroups.map((entry) => entry.value));
                  const pct = Math.round((group.value / max) * 100);
                  return (
                    <div key={group.name}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-[#374151] font-medium">{group.name}</span>
                        <span className="text-[#667085]">{group.value}</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EEF2F0] overflow-hidden">
                        <div className={cn('h-full rounded-full bg-[#D6E9DD]', widthClassFromPercent(pct))} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                <p className="text-xs text-[#667085] font-semibold uppercase tracking-wider">{t('Risk Segmentation')}</p>
                {analytics.patientMix.riskSegments.map((segment) => {
                  const total = Math.max(1, analytics.patientMix.riskSegments.reduce((acc, row) => acc + row.value, 0));
                  const pct = Math.round((segment.value / total) * 100);
                  const tone =
                    segment.name === 'High'
                      ? 'bg-[#FDDDCB]'
                      : segment.name === 'Medium'
                        ? 'bg-[#FEF3C7]'
                        : 'bg-[#DCFCE7]';
                  return (
                    <div key={segment.name}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-[#374151] font-medium">{t(segment.name)}</span>
                        <span className="text-[#667085]">
                          {segment.value} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EEF2F0] overflow-hidden">
                        <div className={cn('h-full rounded-full', tone, widthClassFromPercent(pct))} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[#6B7280]">
                {t('Completion rate: {{value}}%', { value: Math.round((analytics.followUpCompliance.completed / complianceTotal) * 100) })}
              </p>
            </div>
          </Panel>
        </div>
      </section>
    </div>
  );
}