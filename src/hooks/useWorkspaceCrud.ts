import { useRef, type Dispatch, type SetStateAction } from 'react';
import type {
  AccentColorId,
  AccountProfile,
  ColumnViewKind,
  ServiceKind,
  TimelineColumn,
  WorkspacePreset,
  WorkspaceState,
} from '../../shared/types';
import {
  getAccountService,
  normalizeInstanceOrigin,
  SERVICE_META,
} from '../../shared/types';
import {
  createAccount,
  createColumn,
  createId,
  createPreset,
  saveWorkspaceState,
} from '../lib/workspaceStorage';
import {
  areSameNormalizedUrl,
  extractPageHintFromUrl,
} from '../lib/columnUrlHelpers';
import {
  withUpdatedColumns,
  withUpdatedHiddenAccounts,
} from '../lib/workspaceMutations';

type ShowToastFn = (
  message: string,
  action?: { label: string; onClick: () => void },
  tone?: 'info' | 'success' | 'warning'
) => void;

interface UseWorkspaceCrudParams {
  workspace: WorkspaceState | null;
  setWorkspace: Dispatch<SetStateAction<WorkspaceState | null>>;
  presets: WorkspacePreset[];
  activePresetId: string;
  hiddenAccountIds: string[];
  accountMap: Map<string, AccountProfile>;
  removingColumnIds: string[];
  setRemovingColumnIds: Dispatch<SetStateAction<string[]>>;
  setActiveColumnId: Dispatch<SetStateAction<string | null>>;
  setReloadSignalByAccount: Dispatch<SetStateAction<Record<string, number>>>;
  cleanupColumnUnread: (columnId: string) => void;
  cleanupAccountUnread: (accountId: string) => void;
  resetAllUnread: (clearStaleBaseline?: boolean) => void;
  extendNotifyWarmup: (durationMs?: number) => void;
  removeAccountHistory: (accountId: string) => void;
  syncAccountHistoryMeta: (
    accountId: string,
    name: string,
    color: AccentColorId
  ) => void;
  showToast: ShowToastFn;
}

export function useWorkspaceCrud({
  workspace,
  setWorkspace,
  presets,
  activePresetId,
  hiddenAccountIds,
  accountMap,
  removingColumnIds,
  setRemovingColumnIds,
  setActiveColumnId,
  setReloadSignalByAccount,
  cleanupColumnUnread,
  cleanupAccountUnread,
  resetAllUnread,
  extendNotifyWarmup,
  removeAccountHistory,
  syncAccountHistoryMeta,
  showToast,
}: UseWorkspaceCrudParams) {
  const handleUpdateColumn = (columnId: string, patch: Partial<TimelineColumn>) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return withUpdatedColumns(
        prev,
        prev.columns.map((col) => (col.id === columnId ? { ...col, ...patch } : col))
      );
    });
  };

  const handleDuplicateColumn = (columnId: string) => {
    if (!workspace) {
      return;
    }
    const source = workspace.columns.find((col) => col.id === columnId);
    if (!source) {
      return;
    }
    const duplicated: TimelineColumn = {
      ...source,
      id: createId('col'),
    };
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const idx = prev.columns.findIndex((col) => col.id === columnId);
      const nextColumns = [...prev.columns];
      nextColumns.splice(idx >= 0 ? idx + 1 : nextColumns.length, 0, duplicated);
      return withUpdatedColumns(prev, nextColumns);
    });
    setActiveColumnId(duplicated.id);
    showToast('カラムを複製しました');
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-column-id="${duplicated.id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    });
  };

  const handleMoveColumn = (columnId: string, direction: -1 | 1) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const matchingIndices = prev.columns
        .map((col, idx) => ({ col, idx }))
        .filter(({ col }) => !hiddenAccountIds.includes(col.accountId));
      const pos = matchingIndices.findIndex(({ col }) => col.id === columnId);
      const targetPos = pos + direction;
      if (pos < 0 || targetPos < 0 || targetPos >= matchingIndices.length) {
        return prev;
      }
      const fromIdx = matchingIndices[pos].idx;
      const toIdx = matchingIndices[targetPos].idx;
      const nextColumns = [...prev.columns];
      const [moved] = nextColumns.splice(fromIdx, 1);
      nextColumns.splice(toIdx, 0, moved);
      return withUpdatedColumns(prev, nextColumns);
    });
  };

  const handleReorderColumn = (
    sourceId: string,
    targetId: string,
    edge: 'left' | 'right'
  ) => {
    if (sourceId === targetId) {
      return;
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const sourceIdx = prev.columns.findIndex((c) => c.id === sourceId);
      const targetIdx = prev.columns.findIndex((c) => c.id === targetId);
      if (sourceIdx < 0 || targetIdx < 0) {
        return prev;
      }
      const nextColumns = [...prev.columns];
      const [moved] = nextColumns.splice(sourceIdx, 1);
      const adjustedTargetIdx = nextColumns.findIndex((c) => c.id === targetId);
      const insertIdx = edge === 'left' ? adjustedTargetIdx : adjustedTargetIdx + 1;
      nextColumns.splice(insertIdx, 0, moved);
      return withUpdatedColumns(prev, nextColumns);
    });
  };

  const handleRemoveColumn = (columnId: string) => {
    if (!workspace || removingColumnIds.includes(columnId)) {
      return;
    }
    const removedIndex = workspace.columns.findIndex((col) => col.id === columnId);
    const removedColumn = removedIndex >= 0 ? workspace.columns[removedIndex] : null;
    const removedAccountName = removedColumn
      ? accountMap.get(removedColumn.accountId)?.name ?? ''
      : '';
    const targetPresetId = workspace.activePresetId;

    setRemovingColumnIds((prev) => [...prev, columnId]);
    window.setTimeout(() => {
      cleanupColumnUnread(columnId);
      setWorkspace((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          columns: prev.columns.filter((col) => col.id !== columnId),
          presets: (prev.presets ?? []).map((preset) => ({
            ...preset,
            columns: preset.columns.filter((col) => col.id !== columnId),
          })),
        };
      });
      setRemovingColumnIds((prev) => prev.filter((id) => id !== columnId));

      if (removedColumn) {
        const label = removedAccountName
          ? `${removedAccountName} · ${removedColumn.title}`
          : removedColumn.title;
        showToast(
          `カラム（${label}）を削除しました`,
          {
            label: '元に戻す',
            onClick: () => {
              setWorkspace((prev) => {
                if (!prev) {
                  return prev;
                }
                if (!prev.accounts.some((a) => a.id === removedColumn.accountId)) {
                  return prev;
                }
                const restoreInto = (cols: TimelineColumn[]): TimelineColumn[] => {
                  if (cols.some((c) => c.id === removedColumn.id)) {
                    return cols;
                  }
                  const next = [...cols];
                  const insertAt = Math.min(Math.max(0, removedIndex), next.length);
                  next.splice(insertAt, 0, removedColumn);
                  return next;
                };
                const nextPresets = (prev.presets ?? []).map((preset) =>
                  preset.id === (targetPresetId ?? prev.activePresetId)
                    ? { ...preset, columns: restoreInto(preset.columns) }
                    : preset
                );
                const isSameActivePreset =
                  !targetPresetId || prev.activePresetId === targetPresetId;
                return {
                  ...prev,
                  columns: isSameActivePreset
                    ? restoreInto(prev.columns)
                    : prev.columns,
                  presets: nextPresets,
                };
              });
              setActiveColumnId(removedColumn.id);
              showToast('カラムを元に戻しました');
              window.requestAnimationFrame(() => {
                const el = document.querySelector(
                  `[data-column-id="${removedColumn.id}"]`
                );
                el?.scrollIntoView({
                  behavior: 'smooth',
                  inline: 'center',
                  block: 'nearest',
                });
              });
            },
          },
          'info'
        );
      }
    }, 150);
  };

  const handleToggleUrlBookmark = (payload: {
    url: string;
    label?: string;
    service?: ServiceKind;
  }) => {
    const trimmedUrl = payload.url.trim();
    if (!trimmedUrl) {
      return;
    }
    const existing = (workspace?.urlBookmarks ?? []).find((b) =>
      areSameNormalizedUrl(b.url, trimmedUrl)
    );
    if (existing) {
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              urlBookmarks: (prev.urlBookmarks ?? []).filter((b) => b.id !== existing.id),
            }
          : prev
      );
      showToast(`お気に入り URL から削除しました: ${existing.label}`);
      return;
    }

    let fallbackLabel = extractPageHintFromUrl(trimmedUrl) ?? '';
    if (!fallbackLabel) {
      try {
        const parsed = new URL(trimmedUrl);
        fallbackLabel = `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname === '/' ? '' : parsed.pathname}`;
      } catch {
        fallbackLabel = trimmedUrl;
      }
    }
    const finalLabel = (payload.label?.trim() || fallbackLabel).slice(0, 40);

    const nextBookmark = {
      id: createId('bmk'),
      label: finalLabel,
      url: trimmedUrl,
      ...(payload.service ? { service: payload.service } : {}),
      createdAt: Date.now(),
    };
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            urlBookmarks: [nextBookmark, ...(prev.urlBookmarks ?? [])],
          }
        : prev
    );
    showToast(`お気に入り URL に保存しました: ${finalLabel}`);
  };

  const handleRemoveUrlBookmark = (bookmarkId: string) => {
    const target = (workspace?.urlBookmarks ?? []).find((b) => b.id === bookmarkId);
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            urlBookmarks: (prev.urlBookmarks ?? []).filter((b) => b.id !== bookmarkId),
          }
        : prev
    );
    if (target) {
      showToast(`お気に入り URL から削除しました: ${target.label}`);
    }
  };

  const handleAddColumn = (payload: {
    accountId: string;
    viewKind: ColumnViewKind;
    customUrl: string;
    rssFeedUrl?: string;
    customLabel?: string;
    width: number;
    readOnly: boolean;
    compactMode: boolean;
  }) => {
    const account = accountMap.get(payload.accountId);
    if (!account) {
      return;
    }
    const baseColumn = createColumn({
      account,
      viewKind: payload.viewKind,
      customLabel: payload.customLabel,
      url: payload.customUrl,
      width: payload.width,
      readOnly: payload.readOnly,
      compactMode: payload.compactMode,
    });
    const nextColumn: TimelineColumn = payload.rssFeedUrl
      ? {
          ...baseColumn,
          title: 'RSS',
          url: payload.rssFeedUrl,
          rssFeedUrl: payload.rssFeedUrl,
        }
      : baseColumn;
    setWorkspace((prev) =>
      prev ? withUpdatedColumns(prev, [...prev.columns, nextColumn]) : prev
    );
    setActiveColumnId(nextColumn.id);
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-column-id="${nextColumn.id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
    });
  };

  const resetColumnUnreadTracking = () => {
    resetAllUnread(false);
  };

  const handleSelectPreset = (presetId: string) => {
    if (presetId === activePresetId) {
      return;
    }
    extendNotifyWarmup(8000);
    const targetPreset = presets.find((p) => p.id === presetId);
    setActiveColumnId(null);
    resetColumnUnreadTracking();
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const target = (prev.presets ?? []).find((p) => p.id === presetId);
      if (!target) {
        return prev;
      }
      return {
        ...prev,
        activePresetId: target.id,
        columns: target.columns,
      };
    });
    if (targetPreset) {
      showToast(`ワークスペース: ${targetPreset.name}`);
    }
  };

  const handleCreatePreset = (payload: { name: string; copyCurrent: boolean }) => {
    if (!workspace) {
      return;
    }
    const nextPreset = createPreset(
      payload.name,
      payload.copyCurrent ? workspace.columns : [],
      payload.copyCurrent ? hiddenAccountIds : []
    );
    setActiveColumnId(null);
    resetColumnUnreadTracking();
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        presets: [...(prev.presets ?? []), nextPreset],
        activePresetId: nextPreset.id,
        columns: nextPreset.columns,
      };
    });
  };

  const handleRenamePreset = (presetId: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) {
      return;
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        presets: (prev.presets ?? []).map((preset) =>
          preset.id === presetId ? { ...preset, name: trimmed } : preset
        ),
      };
    });
  };

  const handleDuplicatePreset = (presetId: string) => {
    const source = presets.find((p) => p.id === presetId);
    if (!source) {
      return;
    }
    const duplicated = createPreset(
      `${source.name} (コピー)`,
      source.columns,
      source.hiddenAccountIds ?? []
    );
    setActiveColumnId(null);
    resetColumnUnreadTracking();
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        presets: [...(prev.presets ?? []), duplicated],
        activePresetId: duplicated.id,
        columns: duplicated.columns,
      };
    });
  };

  const handleDeletePreset = (presetId: string) => {
    if (presets.length <= 1) {
      return;
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const remaining = (prev.presets ?? []).filter((p) => p.id !== presetId);
      if (remaining.length === 0) {
        return prev;
      }
      const nextActive =
        prev.activePresetId === presetId
          ? remaining[0]
          : remaining.find((p) => p.id === prev.activePresetId) ?? remaining[0];
      return {
        ...prev,
        presets: remaining,
        activePresetId: nextActive.id,
        columns: nextActive.columns,
      };
    });
    if (activePresetId === presetId) {
      setActiveColumnId(null);
      resetColumnUnreadTracking();
    }
  };

  const handleAddAccount = (payload: {
    name: string;
    handle: string;
    service: ServiceKind;
    instanceUrl?: string;
    color: AccentColorId;
    defaultReadOnly: boolean;
    notificationsEnabled: boolean;
    dmNotificationsEnabled: boolean;
    openHomeColumn: boolean;
  }) => {
    const nextAccount = createAccount({
      name: payload.name,
      handle: payload.handle,
      service: payload.service,
      instanceUrl: payload.instanceUrl,
      color: payload.color,
      defaultReadOnly: payload.defaultReadOnly,
      notificationsEnabled: payload.notificationsEnabled,
      dmNotificationsEnabled: payload.dmNotificationsEnabled,
    });
    const createdColumn = payload.openHomeColumn
      ? createColumn({
          account: nextAccount,
          viewKind: 'home',
          width: 440,
          readOnly: nextAccount.defaultReadOnly,
          compactMode: true,
        })
      : null;
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const nextColumns = createdColumn ? [...prev.columns, createdColumn] : prev.columns;
      return withUpdatedColumns(
        {
          ...prev,
          accounts: [...prev.accounts, nextAccount],
        },
        nextColumns
      );
    });
    if (createdColumn) {
      setActiveColumnId(createdColumn.id);
      window.requestAnimationFrame(() => {
        const el = document.querySelector(`[data-column-id="${createdColumn.id}"]`);
        el?.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
      });
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    const target = accountMap.get(accountId);
    if (workspace) {
      await saveWorkspaceState(workspace).catch(() => {});
    }
    if (target && window.desktop) {
      void window.desktop.clearAccountSession(target.partition).catch(() => {});
    }
    cleanupAccountUnread(accountId);
    removeAccountHistory(accountId);
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const nextPresets = (prev.presets ?? []).map((preset) => ({
        ...preset,
        columns: preset.columns.filter((c) => c.accountId !== accountId),
        hiddenAccountIds: (preset.hiddenAccountIds ?? []).filter(
          (id) => id !== accountId
        ),
      }));
      return {
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== accountId),
        columns: prev.columns.filter((c) => c.accountId !== accountId),
        presets: nextPresets,
      };
    });
  };

  const handleResetSession = async (account: AccountProfile) => {
    if (window.desktop) {
      await window.desktop.clearAccountSession(account.partition);
    }
    setReloadSignalByAccount((prev) => ({
      ...prev,
      [account.id]: (prev[account.id] ?? 0) + 1,
    }));
  };

  const handleOpenAccountLoginWindow = async (
    account: AccountProfile,
    overrideUrl?: string
  ) => {
    if (!window.desktop) {
      return;
    }
    const service = getAccountService(account);
    const targetUrl =
      overrideUrl || normalizeInstanceOrigin(service, account.instanceUrl);
    try {
      await window.desktop.openAccountLoginWindow({
        partition: account.partition,
        accountName: account.name,
        service,
        url: targetUrl,
      });
      setReloadSignalByAccount((prev) => ({
        ...prev,
        [account.id]: (prev[account.id] ?? 0) + 1,
      }));
      showToast(`${account.name} のカラムを再読み込みしました`);
    } catch {
      showToast('ログインウィンドウを開けませんでした');
    }
  };

  const handleUpdateAccount = (
    accountId: string,
    patch: {
      name: string;
      handle: string;
      instanceUrl?: string;
      color: AccentColorId;
      defaultReadOnly: boolean;
    }
  ) => {
    const trimmed = patch.name.trim();
    if (!trimmed) {
      return;
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        accounts: prev.accounts.map((account) => {
          if (account.id !== accountId) {
            return account;
          }
          const svc = getAccountService(account);
          const nextInstanceUrl = SERVICE_META[svc].supportsCustomInstance
            ? normalizeInstanceOrigin(svc, patch.instanceUrl)
            : undefined;
          return {
            ...account,
            name: trimmed,
            handle: patch.handle.trim().replace(/^@/, ''),
            ...(nextInstanceUrl ? { instanceUrl: nextInstanceUrl } : {}),
            color: patch.color,
            defaultReadOnly: patch.defaultReadOnly,
          };
        }),
      };
    });
    syncAccountHistoryMeta(accountId, trimmed, patch.color);
  };

  const handleToggleAccountNotifications = (accountId: string) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        accounts: prev.accounts.map((account) =>
          account.id === accountId
            ? {
                ...account,
                notificationsEnabled: account.notificationsEnabled === false,
              }
            : account
        ),
      };
    });
  };

  const handleToggleAccountDmNotifications = (accountId: string) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        accounts: prev.accounts.map((account) => {
          if (account.id !== accountId) {
            return account;
          }
          const currentDmOn =
            (account.dmNotificationsEnabled ?? account.notificationsEnabled) !== false;
          return {
            ...account,
            dmNotificationsEnabled: !currentDmOn,
          };
        }),
      };
    });
  };

  const prevHiddenBeforeSoloRef = useRef<{
    presetId: string;
    accountId: string;
    hiddenIds: string[];
  } | null>(null);

  const handleToggleAccountVisibility = (accountId: string) => {
    prevHiddenBeforeSoloRef.current = null;
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const active = (prev.presets ?? []).find((p) => p.id === prev.activePresetId);
      const current = active?.hiddenAccountIds ?? [];
      const next = current.includes(accountId)
        ? current.filter((id) => id !== accountId)
        : [...current, accountId];
      return withUpdatedHiddenAccounts(prev, next);
    });
  };

  const handleSoloAccount = (accountId: string) => {
    if (!workspace) {
      return;
    }
    const targetAccount = workspace.accounts.find((a) => a.id === accountId);
    if (!targetAccount || workspace.accounts.length <= 1) {
      return;
    }
    const otherAccountIds = workspace.accounts
      .map((a) => a.id)
      .filter((id) => id !== accountId);
    const active = (workspace.presets ?? []).find(
      (p) => p.id === workspace.activePresetId
    );
    const currentHidden = active?.hiddenAccountIds ?? [];
    const isAlreadySolo =
      otherAccountIds.length > 0 &&
      !currentHidden.includes(accountId) &&
      otherAccountIds.every((id) => currentHidden.includes(id));

    if (isAlreadySolo) {
      const saved = prevHiddenBeforeSoloRef.current;
      const restoreIds =
        saved &&
        saved.presetId === (workspace.activePresetId ?? '') &&
        saved.accountId === accountId
          ? saved.hiddenIds.filter((id) =>
              workspace.accounts.some((a) => a.id === id)
            )
          : [];
      prevHiddenBeforeSoloRef.current = null;
      setWorkspace((prev) =>
        prev ? withUpdatedHiddenAccounts(prev, restoreIds) : prev
      );
      showToast('アカウント表示フィルタを元に戻しました');
      return;
    }

    prevHiddenBeforeSoloRef.current = {
      presetId: workspace.activePresetId ?? '',
      accountId,
      hiddenIds: [...currentHidden],
    };
    setWorkspace((prev) =>
      prev ? withUpdatedHiddenAccounts(prev, otherAccountIds) : prev
    );
    showToast(`${targetAccount.name} のみ単独表示（再右クリックで元に戻す）`);
  };

  const handleShowAllAccounts = () => {
    prevHiddenBeforeSoloRef.current = null;
    setWorkspace((prev) => (prev ? withUpdatedHiddenAccounts(prev, []) : prev));
  };

  return {
    handleUpdateColumn,
    handleDuplicateColumn,
    handleMoveColumn,
    handleReorderColumn,
    handleRemoveColumn,
    handleToggleUrlBookmark,
    handleRemoveUrlBookmark,
    handleAddColumn,
    resetColumnUnreadTracking,
    handleSelectPreset,
    handleCreatePreset,
    handleRenamePreset,
    handleDuplicatePreset,
    handleDeletePreset,
    handleAddAccount,
    handleDeleteAccount,
    handleResetSession,
    handleOpenAccountLoginWindow,
    handleUpdateAccount,
    handleToggleAccountNotifications,
    handleToggleAccountDmNotifications,
    handleToggleAccountVisibility,
    handleSoloAccount,
    handleShowAllAccounts,
  };
}
