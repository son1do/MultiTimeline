export interface Env {
  DISCORD_FEEDBACK_WEBHOOK_URL: string;
}

type FeedbackCategory = 'bug' | 'feature' | 'other';

interface IncomingFeedback {
  category?: unknown;
  title?: unknown;
  description?: unknown;
  contact?: unknown;
  appVersion?: unknown;
  platform?: unknown;
  diagnostics?: unknown;
  website?: unknown; // Honeypot field for bots
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 3;
const rateBuckets = new Map<string, number[]>();

const CATEGORY_META: Record<
  FeedbackCategory,
  { label: string; color: number }
> = {
  bug: { label: '🐞 バグ報告', color: 0xef4444 },
  feature: { label: '💡 機能改善・要望', color: 0x3b82f6 },
  other: { label: '💬 その他', color: 0x64748b },
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function isRateLimited(ip: string, now: number): boolean {
  const prev = rateBuckets.get(ip) ?? [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  if (rateBuckets.size > 500) {
    for (const [key, list] of rateBuckets.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        rateBuckets.delete(key);
      }
    }
  }
  return false;
}

function readString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLen);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({ ok: true, service: 'multitimeline-feedback-worker' });
    }

    if (request.method !== 'POST' || url.pathname !== '/api/feedback') {
      return jsonResponse({ ok: false, error: 'Not found' }, 404);
    }

    const webhookUrl = env.DISCORD_FEEDBACK_WEBHOOK_URL?.trim();
    if (!webhookUrl) {
      console.error(JSON.stringify({ event: 'missing_webhook_secret' }));
      return jsonResponse(
        { ok: false, error: '送信先が未設定です。管理者にお問い合わせください。' },
        503
      );
    }

    const clientIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (isRateLimited(clientIp, Date.now())) {
      return jsonResponse(
        { ok: false, error: '短時間の連続送信は制限されています。1分ほど待ってから再試行してください。' },
        429
      );
    }

    const MAX_PAYLOAD_BYTES = 32 * 1024;
    let payload: IncomingFeedback;
    try {
      const contentLength = Number(request.headers.get('content-length') ?? '0');
      if (Number.isFinite(contentLength) && contentLength > MAX_PAYLOAD_BYTES) {
        return jsonResponse({ ok: false, error: '送信データが大きすぎます。' }, 413);
      }
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).byteLength > MAX_PAYLOAD_BYTES) {
        return jsonResponse({ ok: false, error: '送信データが大きすぎます。' }, 413);
      }
      payload = JSON.parse(rawBody) as IncomingFeedback;
    } catch {
      return jsonResponse({ ok: false, error: '不正な JSON 形式です。' }, 400);
    }

    // Silently accept bot honeypot submissions without forwarding to Discord
    if (typeof payload.website === 'string' && payload.website.trim().length > 0) {
      return jsonResponse({ ok: true });
    }

    const rawCategory = readString(payload.category, 16);
    const category: FeedbackCategory =
      rawCategory === 'bug' || rawCategory === 'feature' || rawCategory === 'other'
        ? rawCategory
        : 'other';

    const title = readString(payload.title, 100);
    const description = readString(payload.description, 2000);
    const contact = readString(payload.contact, 100);
    const appVersion = readString(payload.appVersion, 32) || 'unknown';
    const platform = readString(payload.platform, 32) || 'unknown';
    const diagnostics = readString(payload.diagnostics, 1500);

    if (!title) {
      return jsonResponse({ ok: false, error: 'タイトルを入力してください。' }, 400);
    }
    if (!description) {
      return jsonResponse({ ok: false, error: '内容を入力してください。' }, 400);
    }

    const meta = CATEGORY_META[category];
    const fields: Array<{ name: string; value: string; inline?: boolean }> = [
      { name: '種別', value: meta.label, inline: true },
      { name: 'バージョン', value: `v${appVersion.replace(/^v/i, '')}`, inline: true },
      { name: 'OS', value: platform, inline: true },
    ];
    if (contact) {
      fields.push({ name: '返信先（任意）', value: contact, inline: false });
    }
    if (diagnostics) {
      fields.push({
        name: '診断ログ（プライバシー保護済み）',
        value: `\`\`\`\n${diagnostics.slice(0, 950)}\n\`\`\``,
        inline: false,
      });
    }

    const discordBody = {
      username: 'MultiTimeline Feedback',
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: `[${meta.label}] ${title}`,
          description,
          color: meta.color,
          fields,
          timestamp: new Date().toISOString(),
        },
      ],
    };

    try {
      const discordRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(discordBody),
      });
      if (!discordRes.ok) {
        console.error(
          JSON.stringify({
            event: 'discord_webhook_error',
            status: discordRes.status,
          })
        );
        return jsonResponse(
          { ok: false, error: '送信に失敗しました。時間をおいて再試行してください。' },
          502
        );
      }
      console.log(
        JSON.stringify({
          event: 'feedback_forwarded',
          category,
          appVersion,
          platform,
        })
      );
      return jsonResponse({ ok: true });
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'discord_fetch_exception',
          message: err instanceof Error ? err.message : String(err),
        })
      );
      return jsonResponse(
        { ok: false, error: '通信エラーが発生しました。' },
        502
      );
    }
  },
};
