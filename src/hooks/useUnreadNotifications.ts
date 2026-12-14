import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  NotificationCategory,
  NotificationFeedItem,
  NotificationHistoryEntry,
  NotificationPreferences,
  UnreadCounts,
  WorkspaceState,
} from '../../shared/types';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  getAccountService,
} from '../../shared/types';
import { playNotificationSound } from '../lib/notificationSound';

const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  reply: '返信・メンション',
  like: 'いいね',
  repost: 'リポスト',
  follow: 'フォロー',
  other: '新着通知',
};

interface UseUnreadNotificationsParams {
  workspace: WorkspaceState | null;
  latestWorkspaceRef: React.MutableRefObject<WorkspaceState | null>;
  dndActive: boolean;
  onlineRecoverSignal: number;
  reloadSignal: number;
  appendNotificationHistory: (batch: NotificationHistoryEntry[]) => void;
  markHistoryAccountKindRead: (
    accountId: string,
    kind: 'notifications' | 'dm'
  ) => void;
}

export function useUnreadNotifications({
  workspace,
  latestWorkspaceRef,
  dndActive,
  onlineRecoverSignal,
  reloadSignal,
  appendNotificationHistory,
  markHistoryAccountKindRead,
}: UseUnreadNotificationsParams) {
  const dndActiveRef = useRef(dndActive);
  dndActiveRef.current = dndActive;
  const [columnUnreadMap, setColumnUnreadMap] = useState<
    Record<string, { accountId: string; counts: UnreadCounts }>
  >({});

  const prevUnreadByAccountRef = useRef<Record<string, UnreadCounts>>({});
  const lastNotifiedAtRef = useRef<Record<string, number>>({});
  const rawColumnUnreadRef = useRef<
    Record<string, { accountId: string; counts: UnreadCounts }>
  >({});
  const staleBaselineRef = useRef<Record<string, UnreadCounts>>({});
  const detailNotifColumnsRef = useRef<Record<string, string>>({});
  const seenNotifIdsByAccountRef = useRef<Record<string, Set<string>>>({});
  const notifyWarmupUntilRef = useRef<number>(Date.now() + 8000);
  const accountWarmupUntilRef = useRef<Record<string, number>>({});
  const seenColumnIdsRef = useRef<Set<string>>(new Set());
  const zeroStreakByColRef = useRef<Record<string, { notifications: number; dm: number }>>(
    {}
  );
  const readCooldownUntilRef = useRef<
    Record<string, { notifications: number; dm: number }>
  >({});

  const extendNotifyWarmup = useCallback((durationMs = 8000) => {
    const nextUntil = Date.now() + durationMs;
    if (nextUntil > notifyWarmupUntilRef.current) {
      notifyWarmupUntilRef.current = nextUntil;
    }
  }, []);

  const unreadByAccount = useMemo(() => {
    const aggregated: Record<string, UnreadCounts> = {};
    for (const entry of Object.values(columnUnreadMap)) {
      const current = aggregated[entry.accountId] ?? { notifications: 0, dm: 0 };
      aggregated[entry.accountId] = {
        notifications: Math.max(current.notifications, entry.counts.notifications),
        dm: Math.max(current.dm, entry.counts.dm),
      };
    }
    return aggregated;
  }, [columnUnreadMap]);

  const notificationPreferences = useMemo<NotificationPreferences>(() => {
    const raw = workspace?.notificationPreferences;
    if (!raw) {
      return DEFAULT_NOTIFICATION_PREFERENCES;
    }
    return {
      categories: {
        ...DEFAULT_NOTIFICATION_PREFERENCES.categories,
        ...(raw.categories ?? {}),
      },
      silentNotifications: Boolean(raw.silentNotifications),
      silentDm: Boolean(raw.silentDm),
      soundPreset: raw.soundPreset ?? 'default',
    };
  }, [workspace?.notificationPreferences]);

  useEffect(() => {
    if (onlineRecoverSignal > 0) {
      extendNotifyWarmup(8000);
    }
  }, [onlineRecoverSignal, extendNotifyWarmup]);

  useEffect(() => {
    if (reloadSignal > 0) {
      extendNotifyWarmup(8000);
    }
  }, [reloadSignal, extendNotifyWarmup]);

  useEffect(() => {
    if (!workspace) {
      return;
    }
    const now = Date.now();
    const isWarmingUp = now < notifyWarmupUntilRef.current;
    const detailActiveAccountIds = new Set(Object.values(detailNotifColumnsRef.current));
    for (const account of workspace.accounts) {
      const current = unreadByAccount[account.id];
      if (!current) {
        continue;
      }

      const prev = prevUnreadByAccountRef.current[account.id];
      prevUnreadByAccountRef.current[account.id] = current;

      const accountWarmupUntil = accountWarmupUntilRef.current[account.id] ?? 0;
      if (!prev || isWarmingUp || now < accountWarmupUntil) {
        continue;
      }

      const cooldown = readCooldownUntilRef.current[account.id];
      const notifInCooldown = Boolean(cooldown && now < cooldown.notifications);
      const dmInCooldown = Boolean(cooldown && now < cooldown.dm);

      const notifEnabled =
        account.notificationsEnabled !== false &&
        !detailActiveAccountIds.has(account.id) &&
        !notifInCooldown;
      const dmEnabled =
        (account.dmNotificationsEnabled ?? account.notificationsEnabled) !== false &&
        !dmInCooldown;

      const notifIncreased = notifEnabled && current.notifications > prev.notifications;
      const dmIncreased = dmEnabled && current.dm > prev.dm;
      if (!notifIncreased && !dmIncreased) {
        continue;
      }

      const lastNotified = lastNotifiedAtRef.current[account.id] ?? 0;
      if (now - lastNotified < 5000) {
        continue;
      }
      lastNotifiedAtRef.current[account.id] = now;

      let title = `[${account.name}] 新着通知`;
      let body = `未読通知が ${current.notifications} 件あります`;
      let silent = notificationPreferences.silentNotifications;
      if (notifIncreased && dmIncreased) {
        title = `[${account.name}] 新着通知・DM`;
        body = `未読通知 ${current.notifications} 件 / 未読DM ${current.dm} 件`;
        silent =
          notificationPreferences.silentNotifications &&
          notificationPreferences.silentDm;
      } else if (dmIncreased) {
        title = `[${account.name}] 新着DM`;
        body = `未読DMが ${current.dm} 件あります`;
        silent = notificationPreferences.silentDm;
      }

      if (window.desktop && !dndActiveRef.current) {
        const preset = notificationPreferences.soundPreset ?? 'default';
        const useCustomSound =
          !silent && (preset === 'chime' || preset === 'pop' || preset === 'bell');
        const effectiveSilent = silent || preset === 'none' || useCustomSound;
        if (useCustomSound) {
          playNotificationSound(preset);
        }
        void window.desktop
          .showNotification({
            title,
            body,
            silent: effectiveSilent,
            accountId: account.id,
            kind: dmIncreased && !notifIncreased ? 'dm' : 'notifications',
          })
          .catch(() => {});
      }

      const historyBatch: NotificationHistoryEntry[] = [];
      const service = getAccountService(account);
      if (notifIncreased) {
        historyBatch.push({
          id: `nh-${now}-${account.id}-notif-${Math.random().toString(36).slice(2, 7)}`,
          accountId: account.id,
          accountName: account.name,
          accountColor: account.color,
          service,
          kind: 'notifications',
          title: `[${account.name}] 新着通知`,
          body: `未読通知が ${current.notifications} 件あります`,
          timestamp: now,
          read: false,
        });
      }
      if (dmIncreased) {
        historyBatch.push({
          id: `nh-${now}-${account.id}-dm-${Math.random().toString(36).slice(2, 7)}`,
          accountId: account.id,
          accountName: account.name,
          accountColor: account.color,
          service,
          kind: 'dm',
          title: `[${account.name}] 新着DM`,
          body: `未読DMが ${current.dm} 件あります`,
          timestamp: now,
          read: false,
        });
      }
      if (historyBatch.length > 0) {
        appendNotificationHistory(historyBatch);
      }
    }
  }, [workspace, unreadByAccount, notificationPreferences, appendNotificationHistory]);

  useEffect(() => {
    if (!window.desktop) {
      return;
    }
    if (dndActive) {
      void window.desktop.setTrayUnreadBadge(false, 0).catch(() => {});
      return;
    }
    let totalUnread = 0;
    for (const counts of Object.values(unreadByAccount)) {
      totalUnread += counts.notifications + counts.dm;
    }
    void window.desktop.setTrayUnreadBadge(totalUnread > 0, totalUnread).catch(() => {});
  }, [unreadByAccount, dndActive]);

  const handleReportUnreadCounts = useCallback(
    (columnId: string, accountId: string, rawCounts: UnreadCounts) => {
      const now = Date.now();
      if (!seenColumnIdsRef.current.has(columnId)) {
        seenColumnIdsRef.current.add(columnId);
        const warmupUntil = now + 15_000;
        if (warmupUntil > (accountWarmupUntilRef.current[accountId] ?? 0)) {
          accountWarmupUntilRef.current[accountId] = warmupUntil;
        }
      }

      const prevRaw = rawColumnUnreadRef.current[columnId]?.counts ?? {
        notifications: 0,
        dm: 0,
      };
      const prevStreak = zeroStreakByColRef.current[columnId] ?? {
        notifications: 0,
        dm: 0,
      };

      let stabilizedNotif = rawCounts.notifications;
      let nextNotifStreak = 0;
      if (rawCounts.notifications === 0 && prevRaw.notifications > 0) {
        nextNotifStreak = prevStreak.notifications + 1;
        if (nextNotifStreak < 2) {
          stabilizedNotif = prevRaw.notifications;
        }
      }

      let stabilizedDm = rawCounts.dm;
      let nextDmStreak = 0;
      if (rawCounts.dm === 0 && prevRaw.dm > 0) {
        nextDmStreak = prevStreak.dm + 1;
        if (nextDmStreak < 2) {
          stabilizedDm = prevRaw.dm;
        }
      }

      zeroStreakByColRef.current[columnId] = {
        notifications: nextNotifStreak,
        dm: nextDmStreak,
      };

      const stabilizedRaw: UnreadCounts = {
        notifications: stabilizedNotif,
        dm: stabilizedDm,
      };
      rawColumnUnreadRef.current[columnId] = { accountId, counts: stabilizedRaw };

      const baseline = staleBaselineRef.current[columnId] ?? { notifications: 0, dm: 0 };
      let nextNotifBaseline = baseline.notifications;
      let effectiveNotifications = stabilizedRaw.notifications;
      if (nextNotifBaseline > 0) {
        if (stabilizedRaw.notifications <= nextNotifBaseline) {
          nextNotifBaseline = stabilizedRaw.notifications;
          effectiveNotifications = 0;
        } else {
          effectiveNotifications = stabilizedRaw.notifications - nextNotifBaseline;
          nextNotifBaseline = 0;
        }
      }

      let nextDmBaseline = baseline.dm;
      let effectiveDm = stabilizedRaw.dm;
      if (nextDmBaseline > 0) {
        if (stabilizedRaw.dm <= nextDmBaseline) {
          nextDmBaseline = stabilizedRaw.dm;
          effectiveDm = 0;
        } else {
          effectiveDm = stabilizedRaw.dm - nextDmBaseline;
          nextDmBaseline = 0;
        }
      }

      if (nextNotifBaseline === 0 && nextDmBaseline === 0) {
        delete staleBaselineRef.current[columnId];
      } else {
        staleBaselineRef.current[columnId] = {
          notifications: nextNotifBaseline,
          dm: nextDmBaseline,
        };
      }

      const effectiveCounts: UnreadCounts = {
        notifications: effectiveNotifications,
        dm: effectiveDm,
      };

      setColumnUnreadMap((prev) => {
        const existing = prev[columnId];
        if (
          existing &&
          existing.accountId === accountId &&
          existing.counts.notifications === effectiveCounts.notifications &&
          existing.counts.dm === effectiveCounts.dm
        ) {
          return prev;
        }
        return {
          ...prev,
          [columnId]: { accountId, counts: effectiveCounts },
        };
      });
    },
    []
  );

  const handleReportNotificationItems = useCallback(
    (
      columnId: string,
      accountId: string,
      items: NotificationFeedItem[] | null,
      scrolledDown = false
    ) => {
      if (items === null) {
        delete detailNotifColumnsRef.current[columnId];
        return;
      }

      detailNotifColumnsRef.current[columnId] = accountId;

      if (items.length === 0) {
        return;
      }

      const existingSet = seenNotifIdsByAccountRef.current[accountId];
      if (!existingSet) {
        seenNotifIdsByAccountRef.current[accountId] = new Set(
          items.map((item) => item.id)
        );
        return;
      }

      const now = Date.now();
      const cooldown = readCooldownUntilRef.current[accountId];
      const accountWarmupUntil = accountWarmupUntilRef.current[accountId] ?? 0;
      const suppressNotification =
        scrolledDown ||
        now < notifyWarmupUntilRef.current ||
        now < accountWarmupUntil ||
        Boolean(cooldown && now < cooldown.notifications);

      const freshItems: NotificationFeedItem[] = [];
      let hitSeen = false;
      for (const item of items) {
        if (existingSet.has(item.id)) {
          hitSeen = true;
          continue;
        }
        existingSet.add(item.id);
        if (!suppressNotification && !hitSeen) {
          freshItems.push(item);
        }
      }

      if (existingSet.size > 160) {
        const trimmed = Array.from(existingSet).slice(-100);
        seenNotifIdsByAccountRef.current[accountId] = new Set(trimmed);
      }

      if (freshItems.length === 0) {
        return;
      }

      const currentWorkspace = latestWorkspaceRef.current;
      const account = currentWorkspace?.accounts.find((a) => a.id === accountId);
      if (!account || account.notificationsEnabled === false) {
        return;
      }

      const prefs: NotificationPreferences = {
        categories: {
          ...DEFAULT_NOTIFICATION_PREFERENCES.categories,
          ...(currentWorkspace?.notificationPreferences?.categories ?? {}),
        },
        silentNotifications: Boolean(
          currentWorkspace?.notificationPreferences?.silentNotifications
        ),
        silentDm: Boolean(currentWorkspace?.notificationPreferences?.silentDm),
        soundPreset:
          currentWorkspace?.notificationPreferences?.soundPreset ?? 'default',
      };

      const anyCategoryEnabled = Object.values(prefs.categories).some(Boolean);
      const matched = freshItems.filter((item) => {
        if (item.category === 'other') {
          return anyCategoryEnabled;
        }
        return prefs.categories[item.category];
      });

      if (matched.length === 0) {
        return;
      }

      const lastNotified = lastNotifiedAtRef.current[accountId] ?? 0;
      if (now - lastNotified < 4000) {
        return;
      }
      lastNotifiedAtRef.current[accountId] = now;

      const first = matched[0];
      const categoryLabel = NOTIFICATION_CATEGORY_LABELS[first.category];
      const title =
        matched.length === 1
          ? `[${account.name}] ${categoryLabel}`
          : `[${account.name}] ${categoryLabel} ほか ${matched.length} 件`;
      const body = first.summary;

      if (window.desktop && !dndActiveRef.current) {
        const preset = prefs.soundPreset ?? 'default';
        const useCustomSound =
          !prefs.silentNotifications &&
          (preset === 'chime' || preset === 'pop' || preset === 'bell');
        const effectiveSilent =
          prefs.silentNotifications || preset === 'none' || useCustomSound;
        if (useCustomSound) {
          playNotificationSound(preset);
        }
        void window.desktop
          .showNotification({
            title,
            body,
            silent: effectiveSilent,
            accountId: account.id,
            kind: 'notifications',
          })
          .catch(() => {});
      }

      const service = getAccountService(account);
      const historyItems: NotificationHistoryEntry[] = matched.map((item, idx) => ({
        id: `nh-${now}-${account.id}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        accountId: account.id,
        accountName: account.name,
        accountColor: account.color,
        service,
        kind: 'notifications',
        category: item.category,
        title: `[${account.name}] ${NOTIFICATION_CATEGORY_LABELS[item.category]}`,
        body: item.summary,
        timestamp: now,
        read: false,
      }));
      appendNotificationHistory(historyItems);
    },
    [appendNotificationHistory, latestWorkspaceRef]
  );

  const handleMarkAccountRead = useCallback(
    (accountId: string, kind: 'notifications' | 'dm') => {
      const cooldownUntil = Date.now() + 12_000;
      const prevCooldown = readCooldownUntilRef.current[accountId] ?? {
        notifications: 0,
        dm: 0,
      };
      readCooldownUntilRef.current[accountId] = {
        notifications:
          kind === 'notifications' ? cooldownUntil : prevCooldown.notifications,
        dm: kind === 'dm' ? cooldownUntil : prevCooldown.dm,
      };

      for (const [colId, entry] of Object.entries(rawColumnUnreadRef.current)) {
        if (entry.accountId !== accountId) {
          continue;
        }
        const currentBaseline = staleBaselineRef.current[colId] ?? {
          notifications: 0,
          dm: 0,
        };
        staleBaselineRef.current[colId] = {
          notifications:
            kind === 'notifications'
              ? entry.counts.notifications
              : currentBaseline.notifications,
          dm: kind === 'dm' ? entry.counts.dm : currentBaseline.dm,
        };
        const currentStreak = zeroStreakByColRef.current[colId];
        if (currentStreak) {
          zeroStreakByColRef.current[colId] = {
            notifications: kind === 'notifications' ? 0 : currentStreak.notifications,
            dm: kind === 'dm' ? 0 : currentStreak.dm,
          };
        }
      }

      const prevAccountUnread = prevUnreadByAccountRef.current[accountId];
      if (prevAccountUnread) {
        prevUnreadByAccountRef.current[accountId] = {
          notifications: kind === 'notifications' ? 0 : prevAccountUnread.notifications,
          dm: kind === 'dm' ? 0 : prevAccountUnread.dm,
        };
      }

      setColumnUnreadMap((prev) => {
        let changed = false;
        const next: Record<string, { accountId: string; counts: UnreadCounts }> = {};
        for (const [colId, entry] of Object.entries(prev)) {
          if (entry.accountId === accountId) {
            const updated: UnreadCounts = {
              notifications: kind === 'notifications' ? 0 : entry.counts.notifications,
              dm: kind === 'dm' ? 0 : entry.counts.dm,
            };
            if (
              updated.notifications !== entry.counts.notifications ||
              updated.dm !== entry.counts.dm
            ) {
              changed = true;
            }
            next[colId] = { accountId, counts: updated };
          } else {
            next[colId] = entry;
          }
        }
        return changed ? next : prev;
      });

      markHistoryAccountKindRead(accountId, kind);
    },
    [markHistoryAccountKindRead]
  );

  const cleanupColumnUnread = useCallback((columnId: string) => {
    delete rawColumnUnreadRef.current[columnId];
    delete staleBaselineRef.current[columnId];
    delete detailNotifColumnsRef.current[columnId];
    delete zeroStreakByColRef.current[columnId];
    seenColumnIdsRef.current.delete(columnId);
    setColumnUnreadMap((prev) => {
      if (!(columnId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[columnId];
      return next;
    });
  }, []);

  const cleanupAccountUnread = useCallback((accountId: string) => {
    delete prevUnreadByAccountRef.current[accountId];
    delete lastNotifiedAtRef.current[accountId];
    delete seenNotifIdsByAccountRef.current[accountId];
    delete readCooldownUntilRef.current[accountId];
    delete accountWarmupUntilRef.current[accountId];
    for (const [colId, acctId] of Object.entries(detailNotifColumnsRef.current)) {
      if (acctId === accountId) {
        delete detailNotifColumnsRef.current[colId];
      }
    }
    for (const [colId, entry] of Object.entries(rawColumnUnreadRef.current)) {
      if (entry.accountId === accountId) {
        delete rawColumnUnreadRef.current[colId];
        delete staleBaselineRef.current[colId];
        delete zeroStreakByColRef.current[colId];
        seenColumnIdsRef.current.delete(colId);
      }
    }
    setColumnUnreadMap((prev) => {
      const next: Record<string, { accountId: string; counts: UnreadCounts }> = {};
      let changed = false;
      for (const [colId, entry] of Object.entries(prev)) {
        if (entry.accountId === accountId) {
          changed = true;
        } else {
          next[colId] = entry;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const resetAllUnread = useCallback((resetSeenIds = false) => {
    rawColumnUnreadRef.current = {};
    staleBaselineRef.current = {};
    detailNotifColumnsRef.current = {};
    zeroStreakByColRef.current = {};
    seenColumnIdsRef.current.clear();
    if (resetSeenIds) {
      prevUnreadByAccountRef.current = {};
      lastNotifiedAtRef.current = {};
      seenNotifIdsByAccountRef.current = {};
      readCooldownUntilRef.current = {};
      accountWarmupUntilRef.current = {};
    }
    setColumnUnreadMap({});
  }, []);

  return {
    columnUnreadMap,
    unreadByAccount,
    notificationPreferences,
    extendNotifyWarmup,
    handleReportUnreadCounts,
    handleReportNotificationItems,
    handleMarkAccountRead,
    cleanupColumnUnread,
    cleanupAccountUnread,
    resetAllUnread,
  };
}
