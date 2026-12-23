import { useEffect, useState } from 'react';
import {
  Bug,
  Copy,
  ExternalLink,
  Lightbulb,
  MessageSquare,
  Send,
} from 'lucide-react';
import type { FeedbackCategory } from '../../shared/types';
import { buildSanitizedDiagnosticReport } from '../lib/diagnosticsLog';
import { openExternalUrl } from '../lib/workspaceMutations';
import { ModalDialog } from './ModalDialog';

interface FeedbackDialogProps {
  open: boolean;
  appVersion?: string;
  accountCount: number;
  columnCount: number;
  startupMs: number | null;
  onClose: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

const GITHUB_ISSUES_NEW_URL = 'https://github.com/son1do/MultiTimeline/issues/new';

const CATEGORY_OPTIONS: Array<{
  value: FeedbackCategory;
  label: string;
  placeholder: string;
}> = [
  {
    value: 'bug',
    label: 'バグ報告',
    placeholder: '発生した現象・再現手順・期待していた動作などを記入してください…',
  },
  {
    value: 'feature',
    label: '機能改善・要望',
    placeholder: '欲しい機能や改善してほしい点、利用シーンなどを記入してください…',
  },
  {
    value: 'other',
    label: 'その他',
    placeholder: 'ご質問やご意見などを自由に記入してください…',
  },
];

export function FeedbackDialog({
  open,
  appVersion,
  accountCount,
  columnCount,
  startupMs,
  onClose,
  onNotify,
}: FeedbackDialogProps) {
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [workerConfigured, setWorkerConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMessage(null);
    if (window.desktop) {
      void window.desktop
        .isFeedbackConfigured()
        .then((configured) => setWorkerConfigured(configured))
        .catch(() => setWorkerConfigured(false));
    } else {
      setWorkerConfigured(false);
    }
  }, [open]);

  const buildDiagnosticsText = (): string => {
    if (!includeDiagnostics) {
      return '';
    }
    return buildSanitizedDiagnosticReport({
      appVersion,
      platform: navigator.platform || 'unknown',
      accountCount,
      columnCount,
      startupMs,
    });
  };

  const buildPlainMarkdown = (): string => {
    const label =
      category === 'bug'
        ? 'バグ報告'
        : category === 'feature'
          ? '機能改善・要望'
          : 'その他';
    const diagnostics = buildDiagnosticsText();
    return [
      `## [${label}] ${title.trim() || '(タイトル未入力)'}`,
      '',
      description.trim(),
      contact.trim() ? `\n**返信先**: ${contact.trim()}` : '',
      diagnostics ? `\n### 診断ログ（プライバシー保護済み）\n\`\`\`\n${diagnostics}\n\`\`\`` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleOpenGitHubIssue = () => {
    const prefix =
      category === 'bug' ? '[Bug] ' : category === 'feature' ? '[Feature] ' : '';
    const params = new URLSearchParams({
      title: `${prefix}${title.trim()}`,
      body: buildPlainMarkdown().slice(0, 3500),
    });
    openExternalUrl(`${GITHUB_ISSUES_NEW_URL}?${params.toString()}`);
  };

  const handleCopyMarkdown = () => {
    void navigator.clipboard
      .writeText(buildPlainMarkdown())
      .then(() => onNotify('入力内容をクリップボードへコピーしました', 'success'))
      .catch(() => onNotify('コピーに失敗しました', 'warning'));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    if (trimmedTitle.length < 2) {
      setErrorMessage('タイトルを 2 文字以上で入力してください。');
      return;
    }
    if (trimmedDesc.length < 5) {
      setErrorMessage('内容を 5 文字以上で入力してください。');
      return;
    }
    if (!window.desktop) {
      handleOpenGitHubIssue();
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await window.desktop.submitFeedback({
        category,
        title: trimmedTitle,
        description: trimmedDesc,
        contact: contact.trim() || undefined,
        diagnostics: buildDiagnosticsText() || undefined,
      });
      if (result.ok) {
        setTitle('');
        setDescription('');
        setContact('');
        onNotify('フィードバックを送信しました。ありがとうございます！', 'success');
        onClose();
      } else {
        setErrorMessage(result.error || '送信に失敗しました。');
      }
    } catch {
      setErrorMessage('送信中にエラーが発生しました。');
    } finally {
      setSubmitting(false);
    }
  };

  const activeCategoryMeta =
    CATEGORY_OPTIONS.find((opt) => opt.value === category) ?? CATEGORY_OPTIONS[0];

  return (
    <ModalDialog open={open} title="バグ報告・機能要望を送る" onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="modal-body">
          <div className="field-group">
            <span className="field-label">種別</span>
            <div className="pref-actions-inline" role="radiogroup" aria-label="お問い合わせ種別">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={category === opt.value}
                  className={category === opt.value ? 'btn btn-primary' : 'btn'}
                  onClick={() => setCategory(opt.value)}
                >
                  {opt.value === 'bug' ? (
                    <Bug size={12} strokeWidth={1.85} />
                  ) : opt.value === 'feature' ? (
                    <Lightbulb size={12} strokeWidth={1.85} />
                  ) : (
                    <MessageSquare size={12} strokeWidth={1.85} />
                  )}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="feedback-title">
              タイトル（必須）
            </label>
            <input
              id="feedback-title"
              type="text"
              className="text-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="例: X のリスト表示が開けない / ○○機能が欲しい"
              required
            />
          </div>

          <div className="field-group">
            <div className="column-settings-row">
              <label className="field-label" htmlFor="feedback-description">
                詳細・再現手順（必須）
              </label>
              <span className="field-hint">{description.length} / 2000</span>
            </div>
            <textarea
              id="feedback-description"
              className="text-input"
              style={{ minHeight: '112px', padding: '8px', resize: 'vertical', lineHeight: 1.5 }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              placeholder={activeCategoryMeta.placeholder}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="feedback-contact">
              返信先（任意・X ID やメールアドレス等）
            </label>
            <input
              id="feedback-contact"
              type="text"
              className="text-input"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              maxLength={100}
              placeholder="返信不要な場合は空欄のままで構いません"
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={includeDiagnostics}
              onChange={(e) => setIncludeDiagnostics(e.target.checked)}
            />
            <span>
              プライバシー保護済みの診断ログ（バージョン・OS・直近エラー）を添付する
            </span>
          </label>

          {workerConfigured === false && (
            <div className="settings-status">
              直接送信エンドポイント（Cloudflare Workers）が未設定のため、「GitHub Issue で開く」または「内容をコピー」をご利用ください。
            </div>
          )}

          {errorMessage && <div className="settings-status">{errorMessage}</div>}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div className="pref-actions-inline">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleOpenGitHubIssue}
              title="入力内容を引き継いで GitHub Issue 作成画面を開く"
            >
              <ExternalLink size={12} strokeWidth={1.8} />
              <span>GitHub Issue</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleCopyMarkdown}
              title="Markdown 形式でコピー"
            >
              <Copy size={12} strokeWidth={1.8} />
              <span>コピー</span>
            </button>
          </div>
          <div className="pref-actions-inline">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              キャンセル
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || title.trim().length < 2 || description.trim().length < 5}
            >
              <Send size={12} strokeWidth={1.85} />
              <span>{submitting ? '送信中…' : '送信する'}</span>
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
