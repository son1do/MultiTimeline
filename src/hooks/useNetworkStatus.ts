import { useEffect, useState } from 'react';

export function useNetworkStatus(showToast: (message: string) => void) {
  const [isOffline, setIsOffline] = useState<boolean>(() => !navigator.onLine);
  const [onlineRecoverSignal, setOnlineRecoverSignal] = useState(0);

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
      showToast('オフラインになりました');
    };
    const handleOnline = () => {
      setIsOffline(false);
      setOnlineRecoverSignal((n) => n + 1);
      showToast('オンラインに復帰しました');
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [showToast]);

  return { isOffline, onlineRecoverSignal };
}
