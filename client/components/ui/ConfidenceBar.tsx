import { cn } from '@/lib/utils';

interface ConfidenceBarProps {
  score: number; // 0-100
  className?: string;
  showLabel?: boolean;
}

export function ConfidenceBar({ score, className, showLabel = true }: ConfidenceBarProps) {
  const clamped = Math.max(0, Math.min(100, score));

  const barColor =
    clamped <= 40 ? 'bg-red-500' :
    clamped <= 70 ? 'bg-amber-400' :
                    'bg-emerald-400';

  const textColor =
    clamped <= 40 ? 'text-red-400' :
    clamped <= 70 ? 'text-amber-400' :
                    'text-emerald-400';

  return (
    <div className={cn('flex items-center gap-2', className)}>
      {showLabel && (
        <span className="text-xs text-white/50 whitespace-nowrap">Confidence</span>
      )}
      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-700', barColor)}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className={cn('text-xs font-bold tabular-nums', textColor)}>
        {clamped}%
      </span>
    </div>
  );
}
