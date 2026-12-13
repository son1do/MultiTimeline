import { useEffect, useRef } from 'react';
import { PenSquare, X } from 'lucide-react';
import type { AccountProfile } from '../../shared/types';
import { ACCENT_COLORS, getAccountService, SERVICE_META } from '../../shared/types';

interface QuickPostDialogProps {
  open: boolean;
  accounts: AccountProfile[];
  onClose: () => void;
  onSelectAccount: (account: AccountProfile) => void;
}

export function QuickPostDialog({
  open,
  accounts,
  onClose,
  onSelectAccount,
}: QuickPostDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const firstOptionRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      window.requestAnimationFrame(() => {
        firstOptionRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      onClose();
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
        <h2 className="modal-title">クイックポスト（送信元アカウントを選択）</h2>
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
        <span className="field-hint">
          誤爆を防ぐため、投稿するアカウントを明示的に選択して独立ウィンドウで開きます。
        </span>

        <div className="account-list">
          {accounts.map((account, idx) => {
            const svc = getAccountService(account);
            return (
              <button
                key={account.id}
                ref={idx === 0 ? firstOptionRef : undefined}
                type="button"
                className="quick-post-option"
                onClick={() => {
                  onSelectAccount(account);
                  onClose();
                }}
              >
                <div className="account-row-main">
                  <span
                    className="color-dot"
                    style={{ backgroundColor: ACCENT_COLORS[account.color].hex }}
                  />
                  <div className="account-row-text">
                    <span className="account-row-name">
                      <span className="service-badge" data-service={svc}>
                        {SERVICE_META[svc].shortLabel}
                      </span>
                      {account.name}
                      {account.handle ? ` (@${account.handle})` : ''}
                    </span>
                    <span className="account-row-sub">
                      {SERVICE_META[svc].label}
                      {account.defaultReadOnly ? ' · default RO' : ''}
                    </span>
                  </div>
                </div>
                <PenSquare size={14} strokeWidth={1.75} className="quick-post-icon" />
              </button>
            );
          })}
        </div>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          キャンセル
        </button>
      </div>
    </dialog>
  );
}
