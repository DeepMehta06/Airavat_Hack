import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/services/auth.context';
import { clearPatientsByWorker, getPatientsByWorker } from '@/services/idb';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import {
  Building2,
  Cake,
  Filter,
  History,
  MapPin,
  MoreVertical,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { Patient } from '@/types';

function toPatientCode(id: string): string {
  return `PAT-${id.split('-')[0]?.toUpperCase() || '000'}`;
}

function getFacility(patient: Patient): string {
  return patient.gramPanchayat || patient.village || 'Community Health Center';
}

function getLocation(patient: Patient): string {
  return [patient.district, patient.state].filter(Boolean).join(', ') || 'Region not recorded';
}

function formatLastCheck(value: string | undefined, t: (key: string, vars?: Record<string, string | number>) => string): string {
  if (!value) return t('No recent check');
  const date = new Date(value);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return t('No recent check');

  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return t('{{value}} mins ago', { value: Math.max(1, mins) });

  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('{{value}} hours ago', { value: hours });

  return date.toLocaleDateString();
}

function hasBleedingComplaint(patient: Patient): boolean {
  return (patient.chiefComplaints || []).join(' ').toLowerCase().includes('bleed');
}

function getCardStatus(patient: Patient): { label: string; tone: 'urgent' | 'active' | 'stable' } {
  if (patient.hasFootUlcer || (patient.isPregnant && hasBleedingComplaint(patient))) {
    return { label: 'URGENT', tone: 'urgent' };
  }

  if (patient.status === 'active') {
    return { label: 'ACTIVE', tone: 'active' };
  }

  return { label: 'STABLE', tone: 'stable' };
}

export default function Patients() {
  const { profile: user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    if (user?.id) {
      getPatientsByWorker(user.id).then(setPatients);
    }
  }, [user]);

  const sortedPatients = useMemo(() => {
    return [...patients].sort((a, b) => {
      const aTime = new Date(a.lastUpdated || a.registrationDate).getTime();
      const bTime = new Date(b.lastUpdated || b.registrationDate).getTime();
      return bTime - aTime;
    });
  }, [patients]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedPatients;

    return sortedPatients.filter((patient) => {
      const searchable = [
        patient.fullName,
        patient.id,
        getFacility(patient),
        getLocation(patient),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(q);
    });
  }, [searchQuery, sortedPatients]);

  const handleClearData = async () => {
    if (!user?.id || isClearing) {
      return;
    }

    const confirmed = window.confirm(
      t('Clear all locally saved patient cards for your account? This cannot be undone.'),
    );
    if (!confirmed) {
      return;
    }

    setIsClearing(true);
    try {
      await clearPatientsByWorker(user.id);
      setPatients([]);
      setSearchQuery('');
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="min-h-full">
      <section className="max-w-7xl w-full mx-auto px-1 md:px-0 py-1 md:py-2">
        <div className="mb-7 rounded-2xl border border-[#2A7B57] bg-gradient-to-r from-[#0F6A47] via-[#1F7A55] to-[#2E8C63] px-5 py-6 shadow-[0_12px_24px_rgba(15,83,58,0.22)]">
          <span className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white/95">
            {t('Welcome Back')}
          </span>
          <h3 className="mt-3 text-2xl md:text-3xl font-extrabold tracking-tight text-white">
            {t('Welcome back, {{name}}', { name: user?.name || t('Community Health Worker') })}
          </h3>
          <p className="mt-1.5 text-sm md:text-base text-[#E8F8EF]">
            {t('Community case overview and patient tracking updated in real time.')}
          </p>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-9">
          <div>
            <h2 className="text-5xl font-bold tracking-tight text-[#0A5D3D]">{t('My Patients')}</h2>
            <p className="text-[#5D6964] mt-2 max-w-xl">
              {t('Comprehensive view of community health records and patient wellness journeys.')}
            </p>
          </div>

          <Button
            onClick={() => navigate('/patient/new')}
            className="h-12 rounded-xl bg-[#005235] hover:bg-[#0E6A47] px-7 font-semibold shadow-md"
          >
            <UserPlus className="w-4 h-4 mr-2" />
            {t('Add Patient')}
          </Button>
        </div>

        <div className="flex justify-end mb-4">
          <button
            type="button"
            onClick={() => void handleClearData()}
            disabled={isClearing || patients.length === 0}
            className="h-8 px-3 rounded-lg border border-[#E4C7C9] bg-[#FFF5F5] text-[#9F1239] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {isClearing ? t('Clearing...') : t('Clear Data')}
          </button>
        </div>

        <div className="bg-[#F2F4F0] rounded-xl p-3 mb-8 flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#79857F]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('Search by name, ID, or facility...')}
              className="w-full h-11 rounded-lg bg-white border-none pl-10 pr-4 text-sm text-[#23342D] outline-none focus:ring-2 focus:ring-[#A8D5BA]"
            />
          </div>
          <button
            type="button"
            className="h-11 px-5 rounded-lg bg-[#E1E3DF] text-[#4F5A55] font-medium text-sm inline-flex items-center gap-2 whitespace-nowrap hover:bg-[#D8DBD7] transition-colors"
          >
            <Filter className="w-4 h-4" />
            {t('Filters')}
          </button>
        </div>

        {filteredPatients.length === 0 ? (
          <Card className="border-dashed border-2 border-[#D6E3DB] bg-[#F8FBF9]">
            <CardContent className="flex flex-col items-center justify-center h-72 text-center">
              <div className="w-14 h-14 rounded-full bg-[#E8EFEA] flex items-center justify-center mb-4">
                <Plus className="w-6 h-6 text-[#0E6A47]" />
              </div>
              <p className="text-[#123426] text-lg font-semibold mb-2">{t('No patient records match this search.')}</p>
              <p className="text-[#5B6962] text-sm">{t('Try another keyword or add a new patient entry.')}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredPatients.map((patient) => {
              const status = getCardStatus(patient);
              const maternalTag = patient.isPregnant
                ? patient.pregnancyWeeks
                  ? t('Pregnant {{value}}w', { value: patient.pregnancyWeeks })
                  : t('Pregnant')
                : t('Not Pregnant');
              const tbTag = patient.tbPatient ? t('TB Flagged') : t('TB Clear');
              const pesticideTag = patient.pesticideExposure ? t('Pesticide Exposure') : t('No Pesticide Exposure');

              return (
                <article
                  key={patient.id}
                  onClick={() => navigate(`/patient/${patient.id}`)}
                  className={cn(
                    'cursor-pointer bg-white rounded-xl p-6 transition-all hover:-translate-y-1 shadow-[0_8px_24px_rgba(0,82,53,0.05)]',
                    status.tone === 'urgent' ? 'border-l-4 border-[#753401]' : ''
                  )}
                >
                  <div className="flex justify-between items-start mb-4">
                    <Avatar className="w-14 h-14 border-2 border-[#E3ECE8]">
                      <AvatarImage
                        src={
                          patient.photoPath ||
                          `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(patient.fullName || 'patient')}`
                        }
                        alt={patient.fullName}
                      />
                      <AvatarFallback className="bg-[#EAF2EE] text-[#0E6A47] font-bold">
                        {(patient.fullName || 'P').charAt(0)}
                      </AvatarFallback>
                    </Avatar>

                    <button type="button" aria-label={t('More patient options')} className="p-2 rounded-full hover:bg-[#F2F4F0]">
                      <MoreVertical className="w-4 h-4 text-[#78827C]" />
                    </button>
                  </div>

                  <h3 className="text-[1.6rem] leading-tight font-bold text-[#1A2521]">{patient.fullName}</h3>
                  <p className="text-[11px] mt-1 uppercase tracking-wider text-[#8A948F] font-semibold">ID: {toPatientCode(patient.id)}</p>

                  <div className="flex gap-4 text-sm text-[#4E5A55] mt-3 mb-5">
                    <span className="inline-flex items-center gap-1.5">
                      <Cake className="w-4 h-4" />
                      {patient.ageYears || '--'} yrs
                    </span>
                    <span className="inline-flex items-center gap-1.5 capitalize">
                      <UserRound className="w-4 h-4" />
                      {patient.gender || 'Unknown'}
                    </span>
                  </div>

                  <div className="space-y-2.5 mb-5 text-sm text-[#2D3B35]">
                    <p className="inline-flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#5A8572]" />
                      {t(getFacility(patient))}
                    </p>
                    <p className="inline-flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#5A8572]" />
                      {t(getLocation(patient))}
                    </p>
                    <p className="inline-flex items-center gap-2">
                      <Phone className="w-4 h-4 text-[#5A8572]" />
                      {patient.phone || t('Phone not available')}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 mb-5">
                    <span className="px-2.5 py-1 bg-[#CBEAD6] text-[#4F6A5A] rounded-full text-[10px] font-bold uppercase tracking-wide">
                      {t('Maternal')}: {maternalTag}
                    </span>
                    <span className="px-2.5 py-1 bg-[#F9E7DC] text-[#753401] rounded-full text-[10px] font-bold uppercase tracking-wide">
                      {t('TB')}: {tbTag}
                    </span>
                    <span className="px-2.5 py-1 bg-[#ECEEEA] text-[#596661] rounded-full text-[10px] font-bold uppercase tracking-wide">
                      {t('Pesticide')}: {pesticideTag}
                    </span>
                  </div>

                  <div className="pt-4 border-t border-[#E5EBE7] flex items-center justify-between text-[11px] font-medium">
                    <span className="inline-flex items-center gap-1 text-[#839088]">
                      <History className="w-3.5 h-3.5" />
                      {t('Last Check: {{value}}', { value: formatLastCheck(patient.lastUpdated || patient.registrationDate, t) })}
                    </span>
                    <span
                      className={cn(
                        'font-bold',
                        status.tone === 'urgent'
                          ? 'text-[#934B19] inline-flex items-center gap-1'
                          : status.tone === 'active'
                            ? 'text-[#005235]'
                            : 'text-[#5F6A65]'
                      )}
                    >
                      {status.tone === 'urgent' && <span className="text-sm leading-none">!</span>}
                      {t(status.label)}
                    </span>
                  </div>
                </article>
              );
            })}

            <article
              onClick={() => navigate('/patient/new')}
              className="border-2 border-dashed border-[#CFD8D2] rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer hover:border-[#8FC7AE] hover:bg-[#F3F8F5] transition-all"
            >
              <div className="w-16 h-16 rounded-full bg-[#EEF3F0] flex items-center justify-center mb-4">
                <Plus className="w-6 h-6 text-[#0E6A47]" />
              </div>
              <h4 className="text-xl font-bold text-[#1A2521] mb-1">{t('Add New Entry')}</h4>
              <p className="text-sm text-[#5E6A64] max-w-[240px]">
                {t('Quickly register a new patient to the regional database.')}
              </p>
            </article>
          </div>
        )}
      </section>
    </div>
  );
}