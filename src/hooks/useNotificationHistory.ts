import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AccentColorId, NotificationHistoryEntry } from '../../shared/types';
import { ACCENT_COLORS, getAccountService } from '../../shared/types';

const NOTIFICATION_HISTORY_STORAGE_KEY = 'multitimeline:notification-history:v1';
const MAX_NOTIFICATION_HISTORY = 100;

function loadInitialNotificationHistory(): NotificationHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item): item is NotificationHistoryEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.accountId === 'string' &&
          typeof item.body === 'string' &&
          typeof item.timestamp === 'number'
      )
      .map((item) => ({
        ...item,
        accountColor:
          item.accountColor && item.accountColor in ACCENT_COLORS
            ? item.accountColor
            : ('cobalt' as AccentColorId),
        service: getAccountService({ service: item.service }),
      }))
      .slice(0, MAX_NOTIFICATION_HISTORY);
  } catch {
    return [];
  }
}

export function useNotificationHistory() {
  const [entries, setEntries] = useState<NotificationHistoryEntry[]>(() =>
    loadInitialNotificationHistory()
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        NOTIFICATION_HISTORY_STORAGE_KEY,
        JSON.stringify(entries.slice(0, MAX_NOTIFICATION_HISTORY))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [entries]);

  const unreadCount = useMemo(
    () => entries.reduce((sum, item) => sum + (item.read ? 0 : 1), 0),
    [entries]
  );

  const appendEntries = useCallback((batch: NotificationHistoryEntry[]) => {
    if (batch.length === 0) {
      return;
    }
    setEntries((prev) => [...batch, ...prev].slice(0, MAX_NOTIFICATION_HISTORY));
  }, []);

  const markEntryRead = useCallback((entryId: string) => {
    setEntries((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, read: true } : item))
    );
  }, []);

  const markAccountKindRead = useCallback(
    (accountId: string, kind: 'notifications' | 'dm') => {
      setEntries((prev) => {
        let changed = false;
        const next = prev.map((entry) => {
          if (!entry.read && entry.accountId === accountId && entry.kind === kind) {
            changed = true;
            return { ...entry, read: true };
          }
          return entry;
        });
        return changed ? next : prev;
      });
    },
    []
  );

  const markAllRead = useCallback(() => {
    setEntries((prev) => prev.map((item) => (item.read ? item : { ...item, read: true })));
  }, []);

  const clearAll = useCallback(() => {
    setEntries([]);
  }, []);

  const removeAccountEntries = useCallback((accountId: string) => {
    setEntries((prev) => prev.filter((entry) => entry.accountId !== accountId));
  }, []);

  const syncAccountMeta = useCallback(
    (accountId: string, accountName: string, accountColor: AccentColorId) => {
      setEntries((prev) =>
        prev.map((entry) =>
          entry.accountId === accountId
            ? { ...entry, accountName, accountColor }
            : entry
        )
      );
    },
    []
  );

  return {
    entries,
    unreadCount,
    appendEntries,
    markEntryRead,
    markAccountKindRead,
    markAllRead,
    clearAll,
    removeAccountEntries,
    syncAccountMeta,
  };
}
