import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BellOff,
  Check,
  Eraser,
  GripVertical,
  LogIn,
  LogOut,
  Mail,
  MailX,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { AccentColorId, AccountProfile, ServiceKind } from '../../shared/types';
import {
  ACCENT_COLOR_ORDER,
  ACCENT_COLORS,
  getAccountService,
  SERVICE_META,
} from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';
import { ModalDialog } from './ModalDialog';
import { AccountCreateForm } from './AccountCreateForm';

interface AccountManagerDialogProps {
  open: boolean;
  accounts: AccountProfile[];
  columnCountByAccount: Record<string, number>;
  onClose: () => void;
  onAddAccount: (payload: {
    name: string;
    handle: string;
    service: ServiceKind;
    instanceUrl?: string;
    color: AccentColorId;
    defaultReadOnly: boolean;
    notificationsEnabled: boolean;
    dmNotificationsEnabled: boolean;
    openHomeColumn: boolean;
  }) => void;
  onUpdateAccount: (
    accountId: string,
    patch: {
      name: string;
      handle: string;
      instanceUrl?: string;
      color: AccentColorId;
      defaultReadOnly: boolean;
    }
  ) => void;
  onToggleNotifications: (accountId: string) => void;
  onToggleDmNotifications: (accountId: string) => void;
  onMoveAccount: (accountId: string, direction: -1 | 1) => void;
  onReorderAccount: (sourceId: string, targetId: string) => void;
  onOpenLoginWindow: (account: AccountProfile) => Promise<void>;
  onResetSession: (account: AccountProfile) => Promise<void>;
  onDeleteAccount: (accountId: string) => void;
}

export function AccountManagerDialog({
  open,
  accounts,
  columnCountByAccount,
  onClose,
  onAddAccount,
  onUpdateAccount,
  onToggleNotifications,
  onToggleDmNotifications,
  onMoveAccount,
  onReorderAccount,
  onOpenLoginWindow,
  onResetSession,
  onDeleteAccount,
}: AccountManagerDialogProps) {
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [cacheBytesByAccount, setCacheBytesByAccount] = useState<
    Record<string, number>
  >({});

  const formatCacheBytes = (bytes: number): string => {
    if (!Number.isFinite(bytes) || bytes <= 0) {
      return '0 KB';
    }
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const refreshCacheSizes = async () => {
    if (!window.desktop) {
      return;
    }
    const desktop = window.desktop;
    const pairs = await Promise.all(
      accounts.map(async (acc) => {
        try {
          const size = await desktop.getSessionCacheSize(acc.partition);
          return [acc.id, size] as const;
        } catch {
          return [acc.id, 0] as const;
        }
      })
    );
    const next: Record<string, number> = {};
    for (const [id, size] of pairs) {
      next[id] = size;
    }
    setCacheBytesByAccount(next);
  };

  useEffect(() => {
    if (!open || !window.desktop) {
      return;
    }
    void refreshCacheSizes();
  }, [open, accounts]);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [draggingAccountId, setDraggingAccountId] = useState<string | null>(null);
  const [dragOverAccountId, setDragOverAccountId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingHandle, setEditingHandle] = useState('');
  const [editingInstanceUrl, setEditingInstanceUrl] = useState('');
  const [editingColor, setEditingColor] = useState<AccentColorId>('cobalt');
  const [editingDefaultReadOnly, setEditingDefaultReadOnly] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setEditingAccountId(null);
    setConfirmingDeleteId(null);
    setEditingName('');
    setEditingHandle('');
    setEditingInstanceUrl('');
    setEditingColor('cobalt');
    setEditingDefaultReadOnly(false);
  }, [open, accounts.length]);

  const handleClearCacheOnly = async (account: AccountProfile) => {
    if (!window.desktop) {
      return;
    }
    setBusyAccountId(account.id);
    try {
      await window.desktop.clearSessionCache(account.partition);
      const nextSize = await window.desktop.getSessionCacheSize(account.partition);
      setCacheBytesByAccount((prev) => ({ ...prev, [account.id]: nextSize }));
    } finally {
      setBusyAccountId(null);
    }
  };

  const handleClearSession = async (account: AccountProfile) => {
    setBusyAccountId(account.id);
    try {
      await onResetSession(account);
    } finally {
      setBusyAccountId(null);
    }
  };

  const handleStartEdit = (account: AccountProfile) => {
    const acctService = getAccountService(account);
    setConfirmingDeleteId(null);
    setEditingAccountId(account.id);
    setEditingName(account.name);
    setEditingHandle(account.handle);
    setEditingInstanceUrl(
      SERVICE_META[acctService].supportsCustomInstance
        ? account.instanceUrl ?? SERVICE_META[acctService].origin
        : ''
    );
    setEditingColor(account.color);
    setEditingDefaultReadOnly(account.defaultReadOnly);
  };

  const handleCancelEdit = () => {
    setEditingAccountId(null);
    setEditingName('');
    setEditingHandle('');
    setEditingInstanceUrl('');
  };

  const handleConfirmEdit = (account: AccountProfile) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      return;
    }
    const acctService = getAccountService(account);
    onUpdateAccount(account.id, {
      name: trimmed,
      handle: editingHandle.trim().replace(/^@/, ''),
      instanceUrl: SERVICE_META[acctService].supportsCustomInstance
        ? editingInstanceUrl.trim() || SERVICE_META[acctService].origin
        : undefined,
      color: editingColor,
      defaultReadOnly: editingDefaultReadOnly,
    });
    setEditingAccountId(null);
    setEditingName('');
    setEditingHandle('');
    setEditingInstanceUrl('');
  };

  return (
    <ModalDialog open={open} title="アカウント管理" onClose={onClose}>
      <div className="modal-body">
        <section className="pref-section">
          <span className="pref-section-title">
            登録済みアカウント（セッションは完全に分離されます）
          </span>
          <div className="account-list">
            {accounts.length === 0 ? (
              <div className="account-row">
                <span className="field-hint">アカウントがまだ登録されていません。</span>
              </div>
            ) : (
              accounts.map((account, idx) => {
                const count = columnCountByAccount[account.id] ?? 0;
                const isEditing = editingAccountId === account.id;
                if (isEditing) {
                  const editingSvc = getAccountService(account);
                  return (
                    <form
                      key={account.id}
                      className="account-edit-panel"
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleConfirmEdit(account);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleCancelEdit();
                        }
                      }}
                    >
                      <div className="account-edit-grid">
                        <div className="field-group">
                          <label className="field-label" htmlFor={`edit-name-${account.id}`}>
                            表示名
                          </label>
                          <input
                            id={`edit-name-${account.id}`}
                            type="text"
                            className="text-input account-rename-input"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            required
                            autoFocus
                          />
                        </div>
                        <div className="field-group">
                          <label className="field-label" htmlFor={`edit-handle-${account.id}`}>
                            ハンドル（任意）
                          </label>
                          <input
                            id={`edit-handle-${account.id}`}
                            type="text"
                            className="text-input account-rename-input"
                            value={editingHandle}
                            onChange={(e) => setEditingHandle(e.target.value)}
                            placeholder="username"
                          />
                        </div>
                      </div>

                      {SERVICE_META[editingSvc].supportsCustomInstance && (
                        <div className="field-group">
                          <label
                            className="field-label"
                            htmlFor={`edit-instance-${account.id}`}
                          >
                            サーバー URL（インスタンス）
                          </label>
                          <input
                            id={`edit-instance-${account.id}`}
                            type="text"
                            className="text-input account-rename-input"
                            value={editingInstanceUrl}
                            onChange={(e) => setEditingInstanceUrl(e.target.value)}
                            placeholder={SERVICE_META[editingSvc].origin}
                          />
                        </div>
                      )}

                      <div className="account-edit-footer">
                        <div className="color-swatch-row">
                          {ACCENT_COLOR_ORDER.map((key) => (
                            <button
                              key={key}
                              type="button"
                              className="color-swatch-btn"
                              data-selected={editingColor === key}
                              onClick={() => setEditingColor(key)}
                              title={ACCENT_COLORS[key].label}
                              aria-label={ACCENT_COLORS[key].label}
                            >
                              <span
                                className="color-swatch-inner"
                                style={{ backgroundColor: ACCENT_COLORS[key].hex }}
                              />
                            </button>
                          ))}
                        </div>

                        <div className="account-row-actions">
                          <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={!editingName.trim()}
                          >
                            <Check size={13} strokeWidth={2} />
                            <span>保存</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={handleCancelEdit}
                          >
                            キャンセル
                          </button>
                        </div>
                      </div>

                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={editingDefaultReadOnly}
                          onChange={(e) => setEditingDefaultReadOnly(e.target.checked)}
                        />
                        <span>新規カラム作成時にデフォルトで閲覧専用ロックにする</span>
                      </label>
                    </form>
                  );
                }

                const accountService = getAccountService(account);
                const notifOn = account.notificationsEnabled !== false;
                const dmOn = (account.dmNotificationsEnabled ?? account.notificationsEnabled) !== false;
                const canDrag =
                  accounts.length > 1 && confirmingDeleteId !== account.id;
                return (
                  <div
                    key={account.id}
                    className="account-row"
                    draggable={canDrag}
                    data-dragging={draggingAccountId === account.id || undefined}
                    data-drag-over={
                      (dragOverAccountId === account.id &&
                        draggingAccountId !== null &&
                        draggingAccountId !== account.id) ||
                      undefined
                    }
                    onDragStart={(e) => {
                      if (!canDrag) {
                        e.preventDefault();
                        return;
                      }
                      setDraggingAccountId(account.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', account.id);
                    }}
                    onDragOver={(e) => {
                      if (!draggingAccountId || draggingAccountId === account.id) {
                        return;
                      }
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverAccountId !== account.id) {
                        setDragOverAccountId(account.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverAccountId === account.id) {
                        setDragOverAccountId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const sourceId =
                        draggingAccountId || e.dataTransfer.getData('text/plain');
                      if (sourceId && sourceId !== account.id) {
                        onReorderAccount(sourceId, account.id);
                      }
                      setDraggingAccountId(null);
                      setDragOverAccountId(null);
                    }}
                    onDragEnd={() => {
                      setDraggingAccountId(null);
                      setDragOverAccountId(null);
                    }}
                  >
                    <div className="account-row-main">
                      {accounts.length > 1 && (
                        <span
                          className="row-drag-handle"
                          title="ドラッグして並び替え"
                          aria-hidden="true"
                        >
                          <GripVertical size={13} strokeWidth={1.75} />
                        </span>
                      )}
                      <span
                        className="color-dot"
                        style={{ backgroundColor: ACCENT_COLORS[account.color].hex }}
                      />
                      <div className="account-row-text">
                        <span className="account-row-name">
                          <span
                            className="service-badge"
                            data-service={accountService}
                            title={SERVICE_META[accountService].label}
                            aria-label={SERVICE_META[accountService].label}
                          >
                            <ServiceGlyph service={accountService} size={11} />
                          </span>
                          <span className="account-row-name-text">
                            {account.name}
                            {account.handle ? ` (@${account.handle})` : ''}
                          </span>
                        </span>
                        <span className="account-row-sub">
                          {count} col
                          {account.defaultReadOnly ? ' · RO' : ''}
                          {` · 通知:${notifOn ? 'ON' : 'OFF'} / DM:${dmOn ? 'ON' : 'OFF'}`}
                          {cacheBytesByAccount[account.id] !== undefined
                            ? ` · キャッシュ ${formatCacheBytes(cacheBytesByAccount[account.id])}`
                            : ''}
                        </span>
                      </div>
                    </div>

                    <div className="account-row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={idx === 0}
                        onClick={() => onMoveAccount(account.id, -1)}
                        title="上へ移動"
                        aria-label={`${account.name}を上へ移動`}
                      >
                        <ArrowUp size={13} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={idx === accounts.length - 1}
                        onClick={() => onMoveAccount(account.id, 1)}
                        title="下へ移動"
                        aria-label={`${account.name}を下へ移動`}
                      >
                        <ArrowDown size={13} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        data-active={notifOn}
                        onClick={() => onToggleNotifications(account.id)}
                        title={
                          notifOn
                            ? '通常通知のデスクトップ通知をオフにする'
                            : '通常通知のデスクトップ通知をオンにする'
                        }
                        aria-label={`${account.name}の通常通知を切替`}
                      >
                        {notifOn ? (
                          <Bell size={13} strokeWidth={1.75} />
                        ) : (
                          <BellOff size={13} strokeWidth={1.75} />
                        )}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        data-active={dmOn}
                        onClick={() => onToggleDmNotifications(account.id)}
                        title={
                          dmOn
                            ? 'DMのデスクトップ通知をオフにする'
                            : 'DMのデスクトップ通知をオンにする'
                        }
                        aria-label={`${account.name}のDM通知を切替`}
                      >
                        {dmOn ? (
                          <Mail size={13} strokeWidth={1.75} />
                        ) : (
                          <MailX size={13} strokeWidth={1.75} />
                        )}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => handleStartEdit(account)}
                        title="アカウント情報を編集"
                        aria-label={`${account.name}の情報を編集`}
                      >
                        <Pencil size={13} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={busyAccountId === account.id}
                        onClick={() => void onOpenLoginWindow(account)}
                        title="独立ウィンドウでログインページを開く（同セッション共有）"
                        aria-label={`${account.name}を独立ウィンドウでログイン`}
                      >
                        <LogIn size={13} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={busyAccountId === account.id}
                        onClick={() => void handleClearCacheOnly(account)}
                        title="キャッシュのみ削除（ログイン状態は維持）"
                        aria-label={`${account.name}のキャッシュのみ削除`}
                      >
                        <Eraser size={13} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={busyAccountId === account.id}
                        onClick={() => void handleClearSession(account)}
                        title="このアカウントのログイン情報（Cookie）を初期化"
                        aria-label={`${account.name}のセッションをリセット`}
                      >
                        <LogOut size={14} strokeWidth={1.75} />
                      </button>
                      {confirmingDeleteId === account.id ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => {
                              setConfirmingDeleteId(null);
                              onDeleteAccount(account.id);
                            }}
                          >
                            削除確定
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setConfirmingDeleteId(null)}
                            title="キャンセル"
                            aria-label="削除をキャンセル"
                          >
                            <X size={14} strokeWidth={1.75} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => setConfirmingDeleteId(account.id)}
                          title="アカウントと関連カラムを削除"
                          aria-label={`${account.name}を削除`}
                        >
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <AccountCreateForm
          resetKey={`${open}-${accounts.length}`}
          defaultColorIndex={accounts.length}
          onAddAccount={onAddAccount}
        />
      </div>

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          閉じる
        </button>
      </div>
    </ModalDialog>
  );
}
