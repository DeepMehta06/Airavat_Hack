import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { MessageSquare, ChevronRight } from 'lucide-react';
import { RiskPill } from '@/components/ui/RiskPill';
import type { Patient, RiskLevel } from '@/types';

interface PatientCardProps {
  patient: Patient;
  lastRiskLevel?: RiskLevel;
}

// Deterministic avatar color from patient ID
const AVATAR_COLORS = [
  'bg-emerald-600', 'bg-teal-600', 'bg-amber-600',
  'bg-purple-600', 'bg-sky-600', 'bg-rose-600',
];

function getAvatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitials(name: string): string {
  return name.trim().split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
}

export function PatientCard({ patient, lastRiskLevel = 'low' }: PatientCardProps) {
  const navigate = useNavigate();
  const avatarColor = getAvatarColor(patient.id);
  const initials = getInitials(patient.fullName);

  const ageStr = patient.ageYears ? `${patient.ageYears}y` : '';
  const genderLabel = patient.gender === 'male' ? 'M' : patient.gender === 'female' ? 'F' : 'O';
  const lastVisit = patient.lastVisitDate
    ? formatDistanceToNow(new Date(patient.lastVisitDate), { addSuffix: true })
    : null;

  const flags: string[] = [
    patient.isPregnant && `Pregnant${patient.pregnancyWeeks ? ` ${patient.pregnancyWeeks}wk` : ''}`,
    patient.tbPatient && 'TB',
    patient.diabetic && 'Diabetic',
    patient.hypertensive && 'HTN',
    patient.hasFootUlcer && 'Foot Ulcer',
  ].filter(Boolean) as string[];

  return (
    <div
      onClick={() => navigate(`/patient/${patient.id}`)}
      className="bg-emerald-950/60 border border-white/8 rounded-xl p-4 hover:border-emerald-500/40 hover:bg-emerald-950/80 transition-all cursor-pointer group"
    >
      {/* Header */}
      <div className="flex items-start gap-3 mb-3">
        <div className={`w-11 h-11 rounded-full ${avatarColor} flex items-center justify-center shrink-0`}>
          <span className="text-white text-sm font-bold">{initials}</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-white font-semibold text-sm truncate">{patient.fullName}</h3>
            <RiskPill level={lastRiskLevel} className="shrink-0" />
          </div>
          <p className="text-white/50 text-xs mt-0.5">
            {[ageStr, genderLabel, patient.village].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-white/6 my-3" />

      {/* Flags row */}
      {flags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {flags.map(f => (
            <span key={f} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
              {f}
            </span>
          ))}
          {patient.bloodGroup !== 'unknown' && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/8 text-white/60">
              {patient.bloodGroup}
            </span>
          )}
        </div>
      )}

      {/* Last visit + complaints */}
      <div className="space-y-1 mb-3">
        {lastVisit && (
          <p className="text-white/40 text-xs">Last visit: {lastVisit}</p>
        )}
        {patient.chiefComplaints.length > 0 && (
          <p className="text-white/60 text-xs line-clamp-1">
            Chief complaint: {patient.chiefComplaints.slice(0, 3).join(', ')}
          </p>
        )}
      </div>

      {/* Divider */}
      <div className="border-t border-white/6 mt-3 pt-3 flex gap-2">
        <button
          onClick={(e) => { e.stopPropagation(); navigate(`/patient/${patient.id}`); }}
          className="flex-1 text-xs font-semibold text-white/60 hover:text-white transition-colors text-center py-1.5 rounded-lg hover:bg-white/5"
        >
          View History
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); navigate(`/chat/${patient.id}`); }}
          className="flex-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors text-center py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 flex items-center justify-center gap-1"
        >
          <MessageSquare className="w-3 h-3" />
          New Chat
          <ChevronRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
