import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BellOff,
  Check,
  Eraser,
  LogIn,
  LogOut,
  Mail,
  MailX,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AccentColorId, AccountProfile, ServiceKind } from '../../shared/types';
import {
  ACCENT_COLORS,
  getAccountService,
  SERVICE_META,
  SERVICE_ORDER,
} from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';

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
  onOpenLoginWindow: (account: AccountProfile) => Promise<void>;
  onResetSession: (account: AccountProfile) => Promise<void>;
  onDeleteAccount: (accountId: string) => void;
}

const COLOR_KEYS: AccentColorId[] = ['cobalt', 'amber', 'sage', 'coral', 'slate', 'plum'];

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
  onOpenLoginWindow,
  onResetSession,
  onDeleteAccount,
}: AccountManagerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [service, setService] = useState<ServiceKind>('x');
  const [instanceUrl, setInstanceUrl] = useState('');
  const [color, setColor] = useState<AccentColorId>('sage');
  const [defaultReadOnly, setDefaultReadOnly] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [dmNotificationsEnabled, setDmNotificationsEnabled] = useState(true);
  const [openHomeColumn, setOpenHomeColumn] = useState(true);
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
  const [editingName, setEditingName] = useState('');
  const [editingHandle, setEditingHandle] = useState('');
  const [editingInstanceUrl, setEditingInstanceUrl] = useState('');
  const [editingColor, setEditingColor] = useState<AccentColorId>('cobalt');
  const [editingDefaultReadOnly, setEditingDefaultReadOnly] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      const nextColor = COLOR_KEYS[accounts.length % COLOR_KEYS.length];
      setColor(nextColor);
      setName('');
      setHandle('');
      setService('x');
      setInstanceUrl('');
      setDefaultReadOnly(false);
      setNotificationsEnabled(true);
      setDmNotificationsEnabled(true);
      setOpenHomeColumn(true);
      setEditingAccountId(null);
      setConfirmingDeleteId(null);
      setEditingName('');
      setEditingHandle('');
      setEditingInstanceUrl('');
      setEditingColor('cobalt');
      setEditingDefaultReadOnly(false);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, accounts.length]);

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      onClose();
    }
  };

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      return;
    }
    onAddAccount({
      name: name.trim(),
      handle: handle.trim().replace(/^@/, ''),
      service,
      instanceUrl: SERVICE_META[service].supportsCustomInstance
        ? instanceUrl.trim() || SERVICE_META[service].origin
        : undefined,
      color,
      defaultReadOnly,
      notificationsEnabled,
      dmNotificationsEnabled,
      openHomeColumn,
    });
    setName('');
    setHandle('');
    setInstanceUrl('');
  };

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
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="modal-header">
        <h2 className="modal-title">アカウント管理</h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="閉じる"
        >
          <X size={15} strokeWidth={1.75} />
        </button>
      </div>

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
                          {COLOR_KEYS.map((key) => (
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
                return (
                  <div key={account.id} className="account-row">
                    <div className="account-row-main">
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
                          {account.name}
                          {account.handle ? ` (@${account.handle})` : ''}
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

        <section className="pref-section">
          <span className="pref-section-title">新しいアカウント枠を追加</span>
          <form onSubmit={handleCreateSubmit} className="pref-card">
            <div className="field-group">
            <span className="field-label">サービス</span>
            <div className="service-selector" role="radiogroup" aria-label="サービス選択">
              {SERVICE_ORDER.map((svc) => (
                <button
                  key={svc}
                  type="button"
                  role="radio"
                  aria-checked={service === svc}
                  className="service-option-btn"
                  data-selected={service === svc}
                  onClick={() => {
                    setService(svc);
                    setInstanceUrl(
                      SERVICE_META[svc].supportsCustomInstance
                        ? SERVICE_META[svc].origin
                        : ''
                    );
                  }}
                >
                  {SERVICE_META[svc].label}
                </button>
              ))}
            </div>
          </div>

          {SERVICE_META[service].supportsCustomInstance && (
            <div className="field-group">
              <label className="field-label" htmlFor="acct-instance">
                サーバー URL（インスタンス）
              </label>
              <input
                id="acct-instance"
                type="text"
                className="text-input"
                value={instanceUrl}
                onChange={(e) => setInstanceUrl(e.target.value)}
                placeholder={SERVICE_META[service].origin}
              />
              <span className="field-hint">
                利用している {SERVICE_META[service].label} サーバーの URL（例: {SERVICE_META[service].origin}）
              </span>
            </div>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="acct-name">
              表示名（ラベル）
            </label>
            <input
              id="acct-name"
              type="text"
              className="text-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例: 仕事用 / ニュース収集 / 趣味垢"
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="acct-handle">
              メモ用ハンドル（任意）
            </label>
            <input
              id="acct-handle"
              type="text"
              className="text-input"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="username（@不要）"
            />
          </div>

          <div className="field-group">
            <span className="field-label">識別カラー</span>
            <div className="color-swatch-row">
              {COLOR_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  className="color-swatch-btn"
                  data-selected={color === key}
                  onClick={() => setColor(key)}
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
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={defaultReadOnly}
              onChange={(e) => setDefaultReadOnly(e.target.checked)}
            />
            <span>新規カラム作成時にデフォルトで閲覧専用ロックにする</span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
            />
            <span>通常通知を Windows デスクトップ通知で受け取る</span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={dmNotificationsEnabled}
              onChange={(e) => setDmNotificationsEnabled(e.target.checked)}
            />
            <span>新着 DM を Windows デスクトップ通知で受け取る</span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={openHomeColumn}
              onChange={(e) => setOpenHomeColumn(e.target.checked)}
            />
            <span>追加と同時にホームタイムラインのカラムを開く</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary">
              <Plus size={14} strokeWidth={2} />
              <span>アカウントを追加</span>
            </button>
          </div>
          </form>
        </section>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          閉じる
        </button>
      </div>
    </dialog>
  );
}
