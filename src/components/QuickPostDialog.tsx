import { useEffect, useRef, useState } from 'react';
import { PenSquare, X } from 'lucide-react';
import type { AccountProfile, ServiceKind } from '../../shared/types';
import {
  ACCENT_COLORS,
  countServiceChars,
  getAccountService,
  SERVICE_CHAR_LIMITS,
  SERVICE_META,
} from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';

interface QuickPostDialogProps {
  open: boolean;
  accounts: AccountProfile[];
  onClose: () => void;
  onLaunchCompose: (payload: { accounts: AccountProfile[]; text: string }) => void;
}

export function QuickPostDialog({
  open,
  accounts,
  onClose,
  onLaunchCompose,
}: QuickPostDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [draftText, setDraftText] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      setDraftText('');
      setSelectedIds(accounts.length > 0 ? [accounts[0].id] : []);
      if (!dialog.open) {
        dialog.showModal();
      }
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, accounts]);

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      onClose();
    }
  };

  const toggleAccount = (accountId: string) => {
    setSelectedIds((prev) =>
      prev.includes(accountId)
        ? prev.filter((id) => id !== accountId)
        : [...prev, accountId]
    );
  };

  const selectedAccounts = accounts.filter((a) => selectedIds.includes(a.id));
  const selectedServices = Array.from(
    new Set<ServiceKind>(selectedAccounts.map((a) => getAccountService(a)))
  );
  const charLength = Array.from(draftText).length;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedAccounts.length === 0) {
      return;
    }
    onLaunchCompose({ accounts: selectedAccounts, text: draftText });
    onClose();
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
      <form onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">クイックポスト / クロスポスト</h2>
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
            <div className="column-settings-row">
              <label className="field-label" htmlFor="cross-post-draft">
                投稿本文（任意・複数アカウントへ同時流し込み）
              </label>
              <span className="mono-value">{charLength} 文字</span>
            </div>
            <textarea
              ref={textareaRef}
              id="cross-post-draft"
              className="textarea-input"
              rows={4}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  if (selectedAccounts.length > 0) {
                    onLaunchCompose({ accounts: selectedAccounts, text: draftText });
                    onClose();
                  }
                }
              }}
              placeholder="本文を入力して複数 SNS へ同時下書き（空のままでも投稿画面を開けます）"
            />
            {selectedServices.length > 0 && (
              <div className="char-limit-strip">
                {selectedServices.map((svc) => {
                  const limit = SERVICE_CHAR_LIMITS[svc];
                  const weightedCount = countServiceChars(svc, draftText);
                  const ratio = limit > 0 ? weightedCount / limit : 0;
                  const state =
                    weightedCount > limit
                      ? 'over'
                      : ratio >= 0.85
                        ? 'warn'
                        : 'ok';
                  const percent = Math.min(100, Math.round(ratio * 100));
                  return (
                    <span
                      key={svc}
                      className="char-limit-chip"
                      data-over={state === 'over'}
                      data-state={state}
                      title={
                        svc === 'x'
                          ? 'X は全角 2 カウント・URL は 23 カウント（日本語最大 140 字）'
                          : undefined
                      }
                    >
                      <span className="char-limit-text">
                        {SERVICE_META[svc].label}: {weightedCount}/{limit}
                      </span>
                      <span className="char-limit-bar" aria-hidden="true">
                        <span
                          className="char-limit-fill"
                          data-state={state}
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="field-group">
            <span className="field-label">
              送信先アカウント（複数選択可・最終送信は各ウィンドウで確認）
            </span>
            <div className="account-list">
              {accounts.map((account) => {
                const svc = getAccountService(account);
                const checked = selectedIds.includes(account.id);
                return (
                  <div key={account.id} className="multi-select-row">
                    <label className="multi-select-label">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAccount(account.id)}
                      />
                      <span
                        className="color-dot"
                        style={{ backgroundColor: ACCENT_COLORS[account.color].hex }}
                      />
                      <span
                        className="service-badge"
                        data-service={svc}
                        title={SERVICE_META[svc].label}
                        aria-label={SERVICE_META[svc].label}
                      >
                        <ServiceGlyph service={svc} size={11} />
                      </span>
                      <span className="account-row-name">
                        {account.name}
                        {account.handle ? ` (@${account.handle})` : ''}
                      </span>
                    </label>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => {
                        onLaunchCompose({ accounts: [account], text: draftText });
                        onClose();
                      }}
                      title={`${account.name} だけで投稿画面を開く`}
                      aria-label={`${account.name} だけで投稿画面を開く`}
                    >
                      <PenSquare size={13} strokeWidth={1.75} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            キャンセル
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={selectedAccounts.length === 0}
          >
            <PenSquare size={13} strokeWidth={2} />
            <span>
              {selectedAccounts.length <= 1
                ? '投稿画面を開く'
                : `${selectedAccounts.length} 件の投稿画面を一括で開く`}
            </span>
          </button>
        </div>
      </form>
    </dialog>
  );
}
