import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppUpdateInfo } from '../../shared/types';

const FALLBACK_RELEASE_URL =
  'https://github.com/son1do/MultiTimeline/releases/latest';

export function useAppUpdate(
  showToast: (
    message: string,
    action?: { label: string; onClick: () => void }
  ) => void,
  onOpenSettings?: () => void
) {
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const startupNotifiedVersionRef = useRef<string | null>(null);

  const checkUpdate = useCallback(
    async (manual = false) => {
      if (!window.desktop) {
        return;
      }
      setCheckingUpdate(true);
      try {
        const info = await window.desktop.checkAppUpdate();
        setUpdateInfo(info);
        const isActuallyNewer =
          info.hasUpdate &&
          info.latestVersion.trim().replace(/^v/i, '') !==
            info.currentVersion.trim().replace(/^v/i, '');
        if (manual) {
          if (info.error) {
            showToast('更新確認に失敗しました');
          } else if (isActuallyNewer) {
            showToast(`新バージョン v${info.latestVersion} が利用可能です`);
          } else {
            showToast(`最新バージョンです (v${info.currentVersion})`);
          }
        } else if (
          isActuallyNewer &&
          startupNotifiedVersionRef.current !== info.latestVersion
        ) {
          startupNotifiedVersionRef.current = info.latestVersion;
          showToast(
            `新バージョン v${info.latestVersion} が利用可能です`,
            onOpenSettings
              ? { label: '更新を確認', onClick: onOpenSettings }
              : undefined
          );
        }
      } catch {
        if (manual) {
          showToast('更新確認に失敗しました');
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    [showToast, onOpenSettings]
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
