import { useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  MediaGalleryPayload,
  ReadLaterItem,
  ServiceKind,
  WorkspaceState,
} from '../../shared/types';
import { getAccountService, stripTrackingParams } from '../../shared/types';
import {
  createColumn,
  createId,
  saveWorkspaceState,
} from '../lib/workspaceStorage';
import {
  areSameNormalizedUrl,
  extractPageHintFromUrl,
  findMatchingAccountForUrl,
} from '../lib/columnUrlHelpers';
import {
  isTimeInDndSchedule,
  withUpdatedColumns,
  withUpdatedHiddenAccounts,
} from '../lib/workspaceMutations';

type ShowToastFn = (
  message: string,
  action?: { label: string; onClick: () => void },
  tone?: 'info' | 'success' | 'warning'
) => void;

export interface AddReadLaterPayload {
  url: string;
  title?: string;
  snippet?: string;
  note?: string;
  service?: ServiceKind | null;
}

interface UseDesktopEventsParams {
  workspace: WorkspaceState | null;
  setWorkspace: Dispatch<SetStateAction<WorkspaceState | null>>;
  latestWorkspaceRef: MutableRefObject<WorkspaceState | null>;
  saveTimerRef: MutableRefObject<number | null>;
  hasPendingSaveRef: MutableRefObject<boolean>;
  highlightTimerRef: MutableRefObject<number | null>;
  extendNotifyWarmup: (durationMs?: number) => void;
  resetAllUnread: (clearHistory?: boolean) => void;
  setSafeReloadSignal: Dispatch<SetStateAction<number>>;
  setReloadSignal: Dispatch<SetStateAction<number>>;
  setQuickPostOpen: Dispatch<SetStateAction<boolean>>;
  setActiveColumnId: Dispatch<SetStateAction<string | null>>;
  setHighlightedColumnId: Dispatch<SetStateAction<string | null>>;
  setDndClockTick: Dispatch<SetStateAction<number>>;
  setNotificationHistoryOpen: Dispatch<SetStateAction<boolean>>;
  setMediaGallery: Dispatch<SetStateAction<MediaGalleryPayload | null>>;
  showToast: ShowToastFn;
}

export function useDesktopEvents({
  workspace,
  setWorkspace,
  latestWorkspaceRef,
  saveTimerRef,
  hasPendingSaveRef,
  highlightTimerRef,
  extendNotifyWarmup,
  resetAllUnread,
  setSafeReloadSignal,
  setReloadSignal,
  setQuickPostOpen,
  setActiveColumnId,
  setHighlightedColumnId,
  setDndClockTick,
  setNotificationHistoryOpen,
  setMediaGallery,
  showToast,
}: UseDesktopEventsParams) {
  const addReadLaterItem = (payload: AddReadLaterPayload) => {
    const rawUrl = payload.url.trim();
    let cleanUrl = rawUrl;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        showToast('http / https の URL のみ保存できます', undefined, 'warning');
        return;
      }
      cleanUrl = stripTrackingParams(parsed.toString());
    } catch {
      showToast('有効な URL を入力してください', undefined, 'warning');
      return;
    }

    const current = latestWorkspaceRef.current;
    const existing = current?.readLaterItems ?? [];
    if (existing.some((item) => areSameNormalizedUrl(item.url, cleanUrl))) {
      showToast('すでに「あとで読む」に保存済みです');
      return;
    }

    const matchedAcc = current
      ? findMatchingAccountForUrl(cleanUrl, current.accounts)
      : null;
    const resolvedService =
      payload.service !== undefined
        ? payload.service
        : matchedAcc
          ? getAccountService(matchedAcc)
          : null;

    const nextItem: ReadLaterItem = {
      id: createId('rl'),
      url: cleanUrl,
      title: payload.title?.trim() || extractPageHintFromUrl(cleanUrl) || cleanUrl,
      ...(payload.snippet ? { snippet: payload.snippet } : {}),
      ...(payload.note ? { note: payload.note } : {}),
      service: resolvedService,
      savedAt: Date.now(),
    };

    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const prevItems = prev.readLaterItems ?? [];
      if (prevItems.some((item) => areSameNormalizedUrl(item.url, cleanUrl))) {
        return prev;
      }
      return {
        ...prev,
        readLaterItems: [nextItem, ...prevItems].slice(0, 200),
      };
    });
    showToast('「あとで読む」に保存しました');
  };

  const addReadLaterItemRef = useRef(addReadLaterItem);
  addReadLaterItemRef.current = addReadLaterItem;

  useEffect(() => {
    if (!workspace) {
      return;
    }
    latestWorkspaceRef.current = workspace;
    hasPendingSaveRef.current = true;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      hasPendingSaveRef.current = false;
      void saveWorkspaceState(workspace);
    }, 250);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [workspace, latestWorkspaceRef, hasPendingSaveRef, saveTimerRef]);

  useEffect(() => {
    const flushWorkspaceSave = () => {
      if (!hasPendingSaveRef.current || !latestWorkspaceRef.current) {
        return;
      }
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      hasPendingSaveRef.current = false;
      void saveWorkspaceState(latestWorkspaceRef.current);
    };

    window.addEventListener('beforeunload', flushWorkspaceSave);
    const unsubscribeResume = window.desktop?.onSystemResume(() => {
      extendNotifyWarmup(8000);
      setSafeReloadSignal((n) => n + 1);
    });
    const unsubscribeTray = window.desktop?.onMinimizeToTrayChanged((enabled) => {
      setWorkspace((prev) => (prev ? { ...prev, minimizeToTray: enabled } : prev));
    });
    const unsubscribeAlwaysOnTop = window.desktop?.onAlwaysOnTopChanged((enabled) => {
      setWorkspace((prev) => (prev ? { ...prev, alwaysOnTop: enabled } : prev));
    });
    const unsubscribeTrayAction = window.desktop?.onTrayAction((action) => {
      if (action === 'reload-all') {
        extendNotifyWarmup(8000);
        setReloadSignal((n) => n + 1);
      } else if (action === 'open-quick-post') {
        setQuickPostOpen(true);
      } else if (
        typeof action === 'object' &&
        action !== null &&
        action.type === 'switch-preset'
      ) {
        const current = latestWorkspaceRef.current;
        const target = (current?.presets ?? []).find((p) => p.id === action.presetId);
        if (current && target && target.id !== current.activePresetId) {
          resetAllUnread(false);
          extendNotifyWarmup(6000);
          setActiveColumnId(target.columns[0]?.id ?? null);
          setWorkspace((prev) => {
            if (!prev) {
              return prev;
            }
            const latestTarget = (prev.presets ?? []).find(
              (p) => p.id === action.presetId
            );
            if (!latestTarget || latestTarget.id === prev.activePresetId) {
              return prev;
            }
            return {
              ...prev,
              activePresetId: latestTarget.id,
              columns: latestTarget.columns,
            };
          });
        }
      } else if (action === 'toggle-dnd') {
        const now = Date.now();
        setDndClockTick(now);
        setWorkspace((prev) => {
          if (!prev) {
            return prev;
          }
          const isManualActive =
            prev.dndUntil === -1 ||
            (typeof prev.dndUntil === 'number' && prev.dndUntil > now);
          if (isManualActive) {
            return { ...prev, dndUntil: null };
          }
          if (isTimeInDndSchedule(prev.dndSchedule, now)) {
            return {
              ...prev,
              dndUntil: null,
              dndSchedule: { ...prev.dndSchedule!, enabled: false },
            };
          }
          return {
            ...prev,
            dndUntil: -1,
          };
        });
      }
    });
    const unsubscribeOpenInAccount = window.desktop?.onOpenUrlInAccount(
      ({ accountId, url }) => {
        const current = latestWorkspaceRef.current;
        const targetAccount = current?.accounts.find((a) => a.id === accountId);
        if (!targetAccount) {
          return;
        }
        const nextColumn = createColumn({
          account: targetAccount,
          viewKind: 'custom',
          url,
          width: 440,
          readOnly: targetAccount.defaultReadOnly,
          compactMode: true,
        });
        const createdColumnId = nextColumn.id;

        setWorkspace((prev) => {
          if (!prev) {
            return prev;
          }
          if (!prev.accounts.some((a) => a.id === accountId)) {
            return prev;
          }
          const activePreset = (prev.presets ?? []).find(
            (p) => p.id === prev.activePresetId
          );
          const currentHidden = activePreset?.hiddenAccountIds ?? [];
          const nextWithColumns = withUpdatedColumns(prev, [
            ...prev.columns,
            nextColumn,
          ]);
          return currentHidden.includes(accountId)
            ? withUpdatedHiddenAccounts(
                nextWithColumns,
                currentHidden.filter((id) => id !== accountId)
              )
            : nextWithColumns;
        });

        window.requestAnimationFrame(() => {
          setActiveColumnId(createdColumnId);
          const el = document.querySelector(`[data-column-id="${createdColumnId}"]`);
          el?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
        });
      }
    );
    const unsubscribeNotificationClick = window.desktop?.onNotificationClick(
      ({ accountId, kind }) => {
        const current = latestWorkspaceRef.current;
        if (!current) {
          return;
        }
        const accountCols = current.columns.filter((col) => col.accountId === accountId);
        if (accountCols.length === 0) {
          setNotificationHistoryOpen(true);
          return;
        }
        const targetCol =
          (kind === 'dm'
            ? accountCols.find((col) => col.viewKind === 'messages')
            : accountCols.find((col) => col.viewKind === 'notifications')) ??
          accountCols[0];

        setWorkspace((prev) => {
          if (!prev) {
            return prev;
          }
          const active = (prev.presets ?? []).find((p) => p.id === prev.activePresetId);
          const currentHidden = active?.hiddenAccountIds ?? [];
          if (!currentHidden.includes(accountId)) {
            return prev;
          }
          return withUpdatedHiddenAccounts(
            prev,
            currentHidden.filter((id) => id !== accountId)
          );
        });

        setActiveColumnId(targetCol.id);
        setHighlightedColumnId(targetCol.id);
        if (highlightTimerRef.current !== null) {
          window.clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = window.setTimeout(() => {
          highlightTimerRef.current = null;
          setHighlightedColumnId(null);
        }, 900);

        window.requestAnimationFrame(() => {
          const el = document.querySelector(`[data-column-id="${targetCol.id}"]`);
          el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        });
      }
    );
    const unsubscribeMediaGallery = window.desktop?.onOpenMediaGallery((payload) => {
      if (payload && Array.isArray(payload.images) && payload.images.length > 0) {
        setMediaGallery(payload);
      }
    });
    const unsubscribeReadLater = window.desktop?.onAddReadLaterItem((payload) => {
      if (!payload?.url) {
        return;
      }
      addReadLaterItemRef.current(payload);
    });
    return () => {
      window.removeEventListener('beforeunload', flushWorkspaceSave);
      unsubscribeResume?.();
      unsubscribeTray?.();
      unsubscribeAlwaysOnTop?.();
      unsubscribeTrayAction?.();
      unsubscribeOpenInAccount?.();
      unsubscribeNotificationClick?.();
      unsubscribeMediaGallery?.();
      unsubscribeReadLater?.();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  return { addReadLaterItem };
}
