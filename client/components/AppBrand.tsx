import { cn } from '@/lib/utils';

type AppBrandProps = {
  className?: string;
  iconClassName?: string;
  textClassName?: string;
  showText?: boolean;
};

export function AppBrand({
  className,
  iconClassName,
  textClassName,
  showText = true,
}: AppBrandProps) {
  return (
    <div className={cn('flex items-center gap-3 min-w-0', className)}>
      <img
        src="/arogyasahayak-logo.svg"
        alt="ArogyaSahayak"
        className={cn('h-10 w-10 rounded-md object-contain shrink-0', iconClassName)}
      />
      {showText && (
        <span
          className={cn(
            'text-2xl font-bold tracking-tight text-emerald-950 whitespace-nowrap [overflow-wrap:normal] [word-break:normal] leading-none',
            textClassName
          )}
        >
          ArogyaSahayak
        </span>
      )}
    </div>
  );
}
