import { cn } from '@/lib/utils';
import type { RiskLevel } from '@/types';

interface RiskPillProps {
  level: RiskLevel;
  className?: string;
}

const config: Record<RiskLevel, { label: string; dot: string; pill: string }> = {
  low:      { label: 'LOW',      dot: 'bg-emerald-400', pill: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  medium:   { label: 'MEDIUM',   dot: 'bg-amber-400',   pill: 'bg-amber-500/15  text-amber-400  border-amber-500/30'  },
  high:     { label: 'HIGH',     dot: 'bg-orange-400',  pill: 'bg-orange-500/15 text-orange-400 border-orange-500/30' },
  critical: { label: 'CRITICAL', dot: 'bg-red-500',     pill: 'bg-red-500/15    text-red-400    border-red-500/30'    },
};

export function RiskPill({ level, className }: RiskPillProps) {
  const c = config[level];
  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-widest border', c.pill, className)}>
      <span className={cn('w-1.5 h-1.5 rounded-full', c.dot, level === 'critical' && 'animate-pulse')} />
      {c.label}
    </span>
  );
}
