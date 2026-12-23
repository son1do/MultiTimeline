import type {
  FeedbackSubmissionPayload,
  FeedbackSubmissionResult,
} from '../shared/types';

// Cloudflare Workers デプロイ後にここへ公開エンドポイント URL を設定してください
// 例: 'https://multitimeline-feedback-worker.<your-subdomain>.workers.dev/api/feedback'
export const DEFAULT_FEEDBACK_ENDPOINT =
  'https://multitimeline-feedback-worker.mktsonido.workers.dev/api/feedback';

export function resolveFeedbackEndpoint(): string | null {
  const raw =
    process.env.MULTITIMELINE_FEEDBACK_URL?.trim() || DEFAULT_FEEDBACK_ENDPOINT.trim();
  if (!raw) {
    return null;
  }
  try {
    const parsed = new URL(raw);
    const isLocalDev =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalDev) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function submitFeedbackToWorker(
  payload: FeedbackSubmissionPayload,
  meta: { appVersion: string; platform: string }
): Promise<FeedbackSubmissionResult> {
  const endpoint = resolveFeedbackEndpoint();
  if (!endpoint) {
    return {
      ok: false,
      notConfigured: true,
      error:
        'フィードバック送信先（Cloudflare Workers URL）が未設定です。下の「GitHub Issue で開く」または「内容をコピー」をご利用ください。',
    };
  }

  const title = (payload.title ?? '').trim().slice(0, 100);
  const description = (payload.description ?? '').trim().slice(0, 2000);
  if (title.length < 2 || description.length < 5) {
    return {
      ok: false,
      error: 'タイトル（2文字以上）と内容（5文字以上）を入力してください。',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': `MultiTimeline/${meta.appVersion}`,
      },
      body: JSON.stringify({
        category: payload.category,
        title,
        description,
        contact: (payload.contact ?? '').trim().slice(0, 100),
        appVersion: meta.appVersion,
        platform: meta.platform,
        diagnostics: payload.diagnostics ? payload.diagnostics.slice(0, 1500) : '',
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };

    if (!response.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || `送信に失敗しました (HTTP ${response.status})`,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? '送信がタイムアウトしました。通信状態を確認して再試行してください。'
          : '通信エラーが発生しました。下の「GitHub Issue で開く」もお試しください。',
    };
  } finally {
    clearTimeout(timeout);
  }
}
