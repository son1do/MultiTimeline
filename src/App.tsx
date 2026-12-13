import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccentColorId,
  AccountProfile,
  ColumnViewKind,
  TimelineColumn,
  WorkspaceState,
} from '../shared/types';
import {
  createAccount,
  createColumn,
  loadWorkspaceState,
  saveWorkspaceState,
} from './lib/workspaceStorage';
import { TopBar } from './components/TopBar';
import { TimelineColumnView } from './components/TimelineColumnView';
import { AddColumnDialog } from './components/AddColumnDialog';
import { AccountManagerDialog } from './components/AccountManagerDialog';

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [filterAccountId, setFilterAccountId] = useState<string | null>(null);
  const [addColumnOpen, setAddColumnOpen] = useState(false);
  const [accountManagerOpen, setAccountManagerOpen] = useState(false);
  const [reloadSignal, setReloadSignal] = useState(0);
  const [scrollTopSignal, setScrollTopSignal] = useState(0);
  const [isAnyResizing, setIsAnyResizing] = useState(false);

  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void loadWorkspaceState().then((loaded) => {
      if (active) {
        setWorkspace(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!workspace) {
      return;
    }
    document.documentElement.dataset.theme = workspace.theme;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void saveWorkspaceState(workspace);
    }, 250);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [workspace]);

  const accountMap = useMemo(() => {
    const map = new Map<string, AccountProfile>();
    if (workspace) {
      for (const account of workspace.accounts) {
        map.set(account.id, account);
      }
    }
    return map;
  }, [workspace]);

  const columnCountByAccount = useMemo(() => {
    const counts: Record<string, number> = {};
    if (workspace) {
      for (const col of workspace.columns) {
        counts[col.accountId] = (counts[col.accountId] ?? 0) + 1;
      }
    }
    return counts;
  }, [workspace]);

  const visibleColumns = useMemo(() => {
    if (!workspace) {
      return [];
    }
    if (!filterAccountId) {
      return workspace.columns;
    }
    return workspace.columns.filter((col) => col.accountId === filterAccountId);
  }, [workspace, filterAccountId]);

  if (!workspace) {
    return <div className="app-shell" />;
  }

  const handleUpdateColumn = (columnId: string, patch: Partial<TimelineColumn>) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        columns: prev.columns.map((col) =>
          col.id === columnId ? { ...col, ...patch } : col
        ),
      };
    });
  };

  const handleMoveColumn = (columnId: string, direction: -1 | 1) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const idx = prev.columns.findIndex((c) => c.id === columnId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= prev.columns.length) {
        return prev;
      }
      const nextColumns = [...prev.columns];
      const [moved] = nextColumns.splice(idx, 1);
      nextColumns.splice(targetIdx, 0, moved);
      return { ...prev, columns: nextColumns };
    });
  };

  const handleRemoveColumn = (columnId: string) => {
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        columns: prev.columns.filter((col) => col.id !== columnId),
      };
    });
  };

  const handleAddColumn = (payload: {
    accountId: string;
    viewKind: ColumnViewKind;
    customUrl: string;
    width: number;
    readOnly: boolean;
    compactMode: boolean;
  }) => {
    const account = accountMap.get(payload.accountId);
    if (!account) {
      return;
    }
    const nextColumn = createColumn({
      account,
      viewKind: payload.viewKind,
      url: payload.customUrl,
      width: payload.width,
      readOnly: payload.readOnly,
      compactMode: payload.compactMode,
    });
    setWorkspace((prev) =>
      prev ? { ...prev, columns: [...prev.columns, nextColumn] } : prev
    );
  };

  const handleAddAccount = (payload: {
    name: string;
    handle: string;
    color: AccentColorId;
    defaultReadOnly: boolean;
    openHomeColumn: boolean;
  }) => {
    const nextAccount = createAccount({
      name: payload.name,
      handle: payload.handle,
      color: payload.color,
      defaultReadOnly: payload.defaultReadOnly,
    });
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      const nextColumns = payload.openHomeColumn
        ? [
            ...prev.columns,
            createColumn({
              account: nextAccount,
              viewKind: 'home',
              width: 440,
              readOnly: nextAccount.defaultReadOnly,
              compactMode: true,
            }),
          ]
        : prev.columns;
      return {
        ...prev,
        accounts: [...prev.accounts, nextAccount],
        columns: nextColumns,
      };
    });
  };

  const handleDeleteAccount = (accountId: string) => {
    const target = accountMap.get(accountId);
    if (target && window.desktop) {
      void window.desktop.clearAccountSession(target.partition).catch(() => {});
    }
    if (filterAccountId === accountId) {
      setFilterAccountId(null);
    }
    setWorkspace((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== accountId),
        columns: prev.columns.filter((c) => c.accountId !== accountId),
      };
    });
  };

  const handleResetSession = async (account: AccountProfile) => {
    if (window.desktop) {
      await window.desktop.clearAccountSession(account.partition);
    }
    setReloadSignal((n) => n + 1);
  };

  const handleRenameAccount = (accountId: string, nextName: string) => {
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
        accounts: prev.accounts.map((account) =>
          account.id === accountId ? { ...account, name: trimmed } : account
        ),
      };
    });
  };

  const handleToggleTheme = () => {
    setWorkspace((prev) =>
      prev
        ? { ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }
        : prev
    );
  };

  return (
    <div className="app-shell">
      <TopBar
        accounts={workspace.accounts}
        columnCount={workspace.columns.length}
        visibleColumnCount={visibleColumns.length}
        filterAccountId={filterAccountId}
        theme={workspace.theme}
        onSelectFilterAccount={setFilterAccountId}
        onReloadAll={() => setReloadSignal((n) => n + 1)}
        onScrollAllTop={() => setScrollTopSignal((n) => n + 1)}
        onOpenAddColumn={() => setAddColumnOpen(true)}
        onOpenAccountManager={() => setAccountManagerOpen(true)}
        onToggleTheme={handleToggleTheme}
      />

      <main className="deck-stage">
        {visibleColumns.length === 0 ? (
          <div className="deck-empty">
            <h2>表示中のカラムがありません</h2>
            <p>
              上部の「アカウント」からアカウント枠を作成し、「カラム追加」でタイムラインを並べて表示できます。
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn"
                onClick={() => setAccountManagerOpen(true)}
              >
                アカウント管理
              </button>
              {workspace.accounts.length > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setAddColumnOpen(true)}
                >
                  カラムを追加
                </button>
              )}
            </div>
          </div>
        ) : (
          visibleColumns.map((column, idx) => {
            const account = accountMap.get(column.accountId);
            if (!account) {
              return null;
            }
            return (
              <TimelineColumnView
                key={column.id}
                column={column}
                account={account}
                index={idx}
                totalCount={visibleColumns.length}
                reloadSignal={reloadSignal}
                scrollTopSignal={scrollTopSignal}
                onUpdateColumn={handleUpdateColumn}
                onMoveColumn={handleMoveColumn}
                onRemoveColumn={handleRemoveColumn}
                onResizeStateChange={setIsAnyResizing}
              />
            );
          })
        )}
      </main>

      {isAnyResizing && <div className="resize-overlay-shield" />}

      <AddColumnDialog
        open={addColumnOpen}
        accounts={workspace.accounts}
        defaultAccountId={filterAccountId}
        onClose={() => setAddColumnOpen(false)}
        onSubmit={handleAddColumn}
      />

      <AccountManagerDialog
        open={accountManagerOpen}
        accounts={workspace.accounts}
        columnCountByAccount={columnCountByAccount}
        onClose={() => setAccountManagerOpen(false)}
        onAddAccount={handleAddAccount}
        onRenameAccount={handleRenameAccount}
        onResetSession={handleResetSession}
        onDeleteAccount={handleDeleteAccount}
      />
    </div>
  );
}
