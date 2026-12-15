import { useCallback, useEffect, useState } from 'react';
import type { AppUpdateInfo } from '../../shared/types';

const FALLBACK_RELEASE_URL =
  'https://github.com/son1do/MultiTimeline/releases/latest';

export function useAppUpdate(showToast: (message: string) => void) {
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const checkUpdate = useCallback(
    async (manual = false) => {
      if (!window.desktop) {
        return;
      }
      setCheckingUpdate(true);
      try {
        const info = await window.desktop.checkAppUpdate();
        setUpdateInfo(info);
        if (manual) {
          if (info.error) {
            showToast('更新確認に失敗しました');
          } else if (info.hasUpdate) {
            showToast(`新バージョン v${info.latestVersion} が利用可能です`);
          } else {
            showToast(`最新バージョンです (v${info.currentVersion})`);
          }
        }
      } catch {
        if (manual) {
          showToast('更新確認に失敗しました');
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!window.desktop) {
      return;
    }
    const timer = window.setTimeout(() => {
      void checkUpdate(false);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [checkUpdate]);

  const openUpdateRelease = useCallback(
    (url?: string) => {
      const targetUrl = url ?? updateInfo?.releaseUrl ?? FALLBACK_RELEASE_URL;
      if (window.desktop) {
        void window.desktop.openExternal(targetUrl).catch(() => {});
      } else {
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
      }
    },
    [updateInfo]
  );

  return {
    updateInfo,
    checkingUpdate,
    checkUpdate,
    openUpdateRelease,
  };
}
