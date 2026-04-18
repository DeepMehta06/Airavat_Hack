import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[100] bg-amber-500/95 backdrop-blur-sm text-amber-950 text-xs font-semibold flex items-center justify-center gap-2 py-2 px-4 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>You are offline. Data is saved locally and will sync when reconnected.</span>
    </div>
  );
}
