import { useEffect, useRef, useState } from 'react';
import { PenSquare } from 'lucide-react';
import type { AccountProfile, ServiceKind } from '../../shared/types';
import {
  ACCENT_COLORS,
  countServiceChars,
  getAccountService,
  SERVICE_CHAR_LIMITS,
  SERVICE_META,
} from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';
import { ModalDialog } from './ModalDialog';

const QUICK_POST_DRAFT_KEY = 'multitimeline:quick-post-draft';
const QUICK_POST_ACCOUNTS_KEY = 'multitimeline:quick-post-accounts';

function loadStoredDraft(): string {
  try {
    return window.localStorage.getItem(QUICK_POST_DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}

function loadStoredSelectedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(QUICK_POST_ACCOUNTS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

interface QuickPostDialogProps {
  open: boolean;
  accounts: AccountProfile[];
  initialDraft?: string | null;
  onClearInitialDraft?: () => void;
  onClose: () => void;
  onLaunchCompose: (payload: { accounts: AccountProfile[]; text: string }) => void;
}

export function QuickPostDialog({
  open,
  accounts,
  initialDraft,
  onClearInitialDraft,
  onClose,
  onLaunchCompose,
}: QuickPostDialogProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const prevOpenRef = useRef(false);
  const [draftText, setDraftText] = useState<string>(() => loadStoredDraft());
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    loadStoredSelectedIds()
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(QUICK_POST_DRAFT_KEY, draftText);
    } catch {
      // Ignore storage quota errors
    }
  }, [draftText]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        QUICK_POST_ACCOUNTS_KEY,
        JSON.stringify(selectedIds)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [selectedIds]);

  useEffect(() => {
    if (open && initialDraft) {
      setDraftText((prev) => (prev ? `${prev}\n${initialDraft}` : initialDraft));
      onClearInitialDraft?.();
    }
  }, [open, initialDraft, onClearInitialDraft]);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open) {
      return;
    }
    const validIds = new Set(accounts.map((a) => a.id));
    setSelectedIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      if (filtered.length > 0) {
        return filtered;
      }
      return accounts.length > 0 ? [accounts[0].id] : [];
    });
    if (justOpened) {
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
  }, [open, accounts]);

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
  const overLimitCount = selectedServices.filter(
    (svc) => countServiceChars(svc, draftText) > SERVICE_CHAR_LIMITS[svc]
  ).length;
  const charLength = Array.from(draftText).length;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedAccounts.length === 0) {
      return;
    }
    onLaunchCompose({ accounts: selectedAccounts, text: draftText });
    setDraftText('');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      title="クイックポスト / クロスポスト"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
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
                if (e.nativeEvent.isComposing || e.keyCode === 229) {
                  return;
                }
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  if (selectedAccounts.length > 0) {
                    onLaunchCompose({ accounts: selectedAccounts, text: draftText });
                    setDraftText('');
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
                  <div
                    key={account.id}
                    className="multi-select-row"
                    data-selected={checked}
                  >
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
                        <span className="account-row-name-text">
                          {account.name}
                          {account.handle ? ` (@${account.handle})` : ''}
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => {
                        onLaunchCompose({ accounts: [account], text: draftText });
                        setDraftText('');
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
              {overLimitCount > 0 ? `（${overLimitCount}件上限超過）` : ''}
            </span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
