import { useEffect, useRef, useState } from 'react';
import { LogOut, Plus, Trash2, X } from 'lucide-react';
import type { AccentColorId, AccountProfile } from '../../shared/types';
import { ACCENT_COLORS } from '../../shared/types';

interface AccountManagerDialogProps {
  open: boolean;
  accounts: AccountProfile[];
  columnCountByAccount: Record<string, number>;
  onClose: () => void;
  onAddAccount: (payload: {
    name: string;
    handle: string;
    color: AccentColorId;
    defaultReadOnly: boolean;
    openHomeColumn: boolean;
  }) => void;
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
  onResetSession,
  onDeleteAccount,
}: AccountManagerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [color, setColor] = useState<AccentColorId>('sage');
  const [defaultReadOnly, setDefaultReadOnly] = useState(false);
  const [openHomeColumn, setOpenHomeColumn] = useState(true);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);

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
      setDefaultReadOnly(false);
      setOpenHomeColumn(true);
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
      color,
      defaultReadOnly,
      openHomeColumn,
    });
    setName('');
    setHandle('');
  };

  const handleClearSession = async (account: AccountProfile) => {
    setBusyAccountId(account.id);
    try {
      await onResetSession(account);
    } finally {
      setBusyAccountId(null);
    }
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
        <div className="field-group">
          <span className="field-label">
            登録済みアカウント（セッションは完全に分離されます）
          </span>
          <div className="account-list">
            {accounts.length === 0 ? (
              <div className="account-row">
                <span className="field-hint">アカウントがまだ登録されていません。</span>
              </div>
            ) : (
              accounts.map((account) => {
                const count = columnCountByAccount[account.id] ?? 0;
                return (
                  <div key={account.id} className="account-row">
                    <div className="account-row-main">
                      <span
                        className="color-dot"
                        style={{ backgroundColor: ACCENT_COLORS[account.color].hex }}
                      />
                      <div className="account-row-text">
                        <span className="account-row-name">
                          {account.name}
                          {account.handle ? ` (@${account.handle})` : ''}
                        </span>
                        <span className="account-row-sub">
                          {count} col{account.defaultReadOnly ? ' · default RO' : ''}
                        </span>
                      </div>
                    </div>

                    <div className="account-row-actions">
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
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onDeleteAccount(account.id)}
                        title="アカウントと関連カラムを削除"
                        aria-label={`${account.name}を削除`}
                      >
                        <Trash2 size={14} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <hr className="section-divider" />

        <form onSubmit={handleCreateSubmit} className="field-group" style={{ gap: '12px' }}>
          <span className="field-label">新しいアカウント枠を追加</span>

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
      </div>

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          閉じる
        </button>
      </div>
    </dialog>
  );
}
