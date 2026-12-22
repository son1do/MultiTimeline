import type { AccountProfile, ColumnViewKind, ServiceKind } from './types';

export const SERVICE_ORDER: ServiceKind[] = [
  'x',
  'bluesky',
  'threads',
  'mastodon',
  'misskey',
  'instagram',
  'reddit',
  'tumblr',
];

export const SERVICE_META: Record<
  ServiceKind,
  {
    label: string;
    shortLabel: string;
    origin: string;
    composeUrl: string;
    supportsCustomInstance: boolean;
  }
> = {
  x: {
    label: 'X',
    shortLabel: 'X',
    origin: 'https://x.com',
    composeUrl: 'https://x.com/compose/post',
    supportsCustomInstance: false,
  },
  bluesky: {
    label: 'Bluesky',
    shortLabel: 'BS',
    origin: 'https://bsky.app',
    composeUrl: 'https://bsky.app/intent/compose',
    supportsCustomInstance: false,
  },
  threads: {
    label: 'Threads',
    shortLabel: 'TH',
    origin: 'https://www.threads.com',
    composeUrl: 'https://www.threads.com/intent/post',
    supportsCustomInstance: false,
  },
  mastodon: {
    label: 'Mastodon',
    shortLabel: 'MD',
    origin: 'https://mastodon.social',
    composeUrl: 'https://mastodon.social/publish',
    supportsCustomInstance: true,
  },
  misskey: {
    label: 'Misskey',
    shortLabel: 'MK',
    origin: 'https://misskey.io',
    composeUrl: 'https://misskey.io/share',
    supportsCustomInstance: true,
  },
  instagram: {
    label: 'Instagram',
    shortLabel: 'IG',
    origin: 'https://www.instagram.com',
    composeUrl: 'https://www.instagram.com/',
    supportsCustomInstance: false,
  },
  reddit: {
    label: 'Reddit',
    shortLabel: 'RD',
    origin: 'https://www.reddit.com',
    composeUrl: 'https://www.reddit.com/submit',
    supportsCustomInstance: false,
  },
  tumblr: {
    label: 'Tumblr',
    shortLabel: 'TM',
    origin: 'https://www.tumblr.com',
    composeUrl: 'https://www.tumblr.com/new/text',
    supportsCustomInstance: false,
  },
};

export function getAccountService(
  account?: Pick<AccountProfile, 'service'> | null
): ServiceKind {
  const s = account?.service;
  if (
    s === 'bluesky' ||
    s === 'threads' ||
    s === 'mastodon' ||
    s === 'misskey' ||
    s === 'instagram' ||
    s === 'reddit' ||
    s === 'tumblr'
  ) {
    return s;
  }
  return 'x';
}

export function normalizeInstanceOrigin(
  service: ServiceKind,
  rawInstanceUrl?: string
): string {
  const fallback = SERVICE_META[service].origin;
  if (!SERVICE_META[service].supportsCustomInstance || !rawInstanceUrl?.trim()) {
    return fallback;
  }
  const trimmed = rawInstanceUrl.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export const SERVICE_CHAR_LIMITS: Record<ServiceKind, number> = {
  x: 280,
  bluesky: 300,
  threads: 500,
  mastodon: 500,
  misskey: 3000,
  instagram: 2200,
  reddit: 40000,
  tumblr: 4096,
};

export function countServiceChars(service: ServiceKind, text: string): number {
  if (service !== 'x') {
    return Array.from(text).length;
  }
  const urlRegex = /https?:\/\/\S+/gi;
  let weight = 0;
  let lastIndex = 0;

  const addWeightedSegment = (segment: string) => {
    for (const ch of segment) {
      const code = ch.codePointAt(0) ?? 0;
      if (
        (code >= 0x0000 && code <= 0x10ff) ||
        (code >= 0x2000 && code <= 0x200d) ||
        (code >= 0x2010 && code <= 0x201f) ||
        (code >= 0x2032 && code <= 0x2037)
      ) {
        weight += 1;
      } else {
        weight += 2;
      }
    }
  };

  for (const match of text.matchAll(urlRegex)) {
    const start = match.index ?? 0;
    addWeightedSegment(text.slice(lastIndex, start));
    weight += 23;
    lastIndex = start + match[0].length;
  }
  addWeightedSegment(text.slice(lastIndex));
  return weight;
}

export function getServiceComposeUrl(
  service: ServiceKind,
  instanceUrl?: string,
  initialText?: string
): string {
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  const text = initialText?.trim();
  const encoded = text ? encodeURIComponent(text) : '';
  switch (service) {
    case 'x':
      return encoded
        ? `https://x.com/intent/post?text=${encoded}`
        : 'https://x.com/compose/post';
    case 'bluesky':
      return encoded
        ? `https://bsky.app/intent/compose?text=${encoded}`
        : 'https://bsky.app/intent/compose?text=';
    case 'threads':
      return encoded
        ? `https://www.threads.com/intent/post?text=${encoded}`
        : 'https://www.threads.com/intent/post';
    case 'mastodon':
      return encoded ? `${origin}/share?text=${encoded}` : `${origin}/publish`;
    case 'misskey':
      return encoded ? `${origin}/share?text=${encoded}` : `${origin}/share`;
    case 'instagram':
      return 'https://www.instagram.com/';
    case 'reddit':
      return encoded
        ? `https://www.reddit.com/submit?text=${encoded}`
        : 'https://www.reddit.com/submit';
    case 'tumblr':
      return encoded
        ? `https://www.tumblr.com/new/text?body=${encoded}`
        : 'https://www.tumblr.com/new/text';
  }
}

export function getServiceSearchUrl(
  service: ServiceKind,
  query: string,
  instanceUrl?: string
): string {
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  const encoded = encodeURIComponent(query.trim());
  switch (service) {
    case 'x':
      return `https://x.com/search?q=${encoded}&f=live`;
    case 'bluesky':
      return `https://bsky.app/search?q=${encoded}`;
    case 'threads':
      return `https://www.threads.com/search?q=${encoded}&serp_type=default`;
    case 'mastodon':
      return `${origin}/search?q=${encoded}`;
    case 'misskey':
      return `${origin}/search?q=${encoded}`;
    case 'instagram':
      return `https://www.instagram.com/explore/search/keyword/?q=${encoded}`;
    case 'reddit':
      return `https://www.reddit.com/search/?q=${encoded}&sort=new`;
    case 'tumblr':
      return `https://www.tumblr.com/search/${encoded}`;
  }
}

export function getServiceViewPresets(
  service: ServiceKind,
  instanceUrl?: string,
  handle?: string
): Record<ColumnViewKind, { label: string; defaultUrl: string }> {
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  const cleanXHandle =
    typeof handle === 'string'
      ? handle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '')
      : '';
  switch (service) {
    case 'x':
      return {
        home: { label: 'ホーム', defaultUrl: 'https://x.com/home' },
        notifications: { label: '通知', defaultUrl: 'https://x.com/notifications' },
        search: { label: '検索', defaultUrl: 'https://x.com/explore' },
        lists: {
          label: 'リスト',
          defaultUrl: cleanXHandle
            ? `https://x.com/${cleanXHandle}/lists`
            : 'https://x.com/i/lists',
        },
        bookmarks: { label: 'ブックマーク', defaultUrl: 'https://x.com/i/bookmarks' },
        messages: { label: 'DM', defaultUrl: 'https://x.com/messages' },
        custom: { label: 'カスタムURL', defaultUrl: 'https://x.com/home' },
      };
    case 'bluesky':
      return {
        home: { label: 'ホーム', defaultUrl: 'https://bsky.app' },
        notifications: { label: '通知', defaultUrl: 'https://bsky.app/notifications' },
        search: { label: '検索', defaultUrl: 'https://bsky.app/search' },
        lists: { label: 'リスト', defaultUrl: 'https://bsky.app/lists' },
        bookmarks: { label: 'フィード', defaultUrl: 'https://bsky.app/feeds' },
        messages: { label: 'チャット', defaultUrl: 'https://bsky.app/messages' },
        custom: { label: 'カスタムURL', defaultUrl: 'https://bsky.app' },
      };
    case 'threads':
      return {
        home: { label: 'ホーム', defaultUrl: `${origin}/` },
        notifications: { label: 'アクティビティ', defaultUrl: `${origin}/activity` },
        search: { label: '検索', defaultUrl: `${origin}/search` },
        lists: { label: 'フォロー中', defaultUrl: `${origin}/following` },
        bookmarks: { label: '保存済み', defaultUrl: `${origin}/saved` },
        messages: { label: 'アクティビティ', defaultUrl: `${origin}/activity` },
        custom: { label: 'カスタムURL', defaultUrl: `${origin}/` },
      };
    case 'mastodon':
      return {
        home: { label: 'ホーム', defaultUrl: `${origin}/home` },
        notifications: { label: '通知', defaultUrl: `${origin}/notifications` },
        search: { label: '探索・検索', defaultUrl: `${origin}/explore` },
        lists: { label: 'リスト', defaultUrl: `${origin}/lists` },
        bookmarks: { label: 'ブックマーク', defaultUrl: `${origin}/bookmarks` },
        messages: { label: 'DM', defaultUrl: `${origin}/conversations` },
        custom: { label: 'ローカルTL', defaultUrl: `${origin}/public/local` },
      };
    case 'misskey':
      return {
        home: { label: 'ホーム', defaultUrl: `${origin}/` },
        notifications: { label: '通知', defaultUrl: `${origin}/my/notifications` },
        search: { label: '見つける', defaultUrl: `${origin}/explore` },
        lists: { label: 'リスト', defaultUrl: `${origin}/my/lists` },
        bookmarks: { label: 'お気に入り', defaultUrl: `${origin}/my/favorites` },
        messages: { label: 'チャンネル', defaultUrl: `${origin}/channels` },
        custom: { label: 'カスタムURL', defaultUrl: `${origin}/` },
      };
    case 'instagram':
      return {
        home: { label: 'ホーム', defaultUrl: 'https://www.instagram.com/' },
        notifications: {
          label: 'アクティビティ',
          defaultUrl: 'https://www.instagram.com/accounts/activity/',
        },
        search: { label: '発見', defaultUrl: 'https://www.instagram.com/explore/' },
        lists: {
          label: 'フォロー中',
          defaultUrl: 'https://www.instagram.com/?variant=following',
        },
        bookmarks: { label: 'リール', defaultUrl: 'https://www.instagram.com/reels/' },
        messages: { label: 'DM', defaultUrl: 'https://www.instagram.com/direct/inbox/' },
        custom: { label: 'カスタムURL', defaultUrl: 'https://www.instagram.com/' },
      };
    case 'reddit':
      return {
        home: { label: 'ホーム', defaultUrl: 'https://www.reddit.com/' },
        notifications: {
          label: '通知',
          defaultUrl: 'https://www.reddit.com/notifications',
        },
        search: { label: '人気', defaultUrl: 'https://www.reddit.com/r/popular/' },
        lists: { label: 'すべて', defaultUrl: 'https://www.reddit.com/r/all/' },
        bookmarks: {
          label: '保存済み',
          defaultUrl: 'https://www.reddit.com/user/me/saved/',
        },
        messages: { label: 'チャット', defaultUrl: 'https://chat.reddit.com/' },
        custom: { label: 'カスタムURL', defaultUrl: 'https://www.reddit.com/' },
      };
    case 'tumblr':
      return {
        home: {
          label: 'ダッシュボード',
          defaultUrl: 'https://www.tumblr.com/dashboard',
        },
        notifications: {
          label: 'アクティビティ',
          defaultUrl: 'https://www.tumblr.com/activity',
        },
        search: {
          label: '探索',
          defaultUrl: 'https://www.tumblr.com/explore/recommended-for-you',
        },
        lists: { label: 'フォロー中', defaultUrl: 'https://www.tumblr.com/following' },
        bookmarks: { label: 'スキ', defaultUrl: 'https://www.tumblr.com/likes' },
        messages: { label: 'メッセージ', defaultUrl: 'https://www.tumblr.com/inbox' },
        custom: {
          label: 'カスタムURL',
          defaultUrl: 'https://www.tumblr.com/dashboard',
        },
      };
  }
}

export const VIEW_PRESETS = getServiceViewPresets('x');

const GLOBAL_TRACKING_PARAM_EXACT = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'igsh',
  'ref_src',
  'ref_url',
  'si',
]);

const X_TRACKING_PARAMS = new Set(['s', 't', 'cxt', 'cn', 'ref']);
const REDDIT_TRACKING_PARAMS = new Set(['rdt', 'share_id']);

export function stripTrackingParams(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return rawUrl;
    }
    const host = parsed.hostname.toLowerCase();
    const isX =
      host === 'x.com' ||
      host === 'twitter.com' ||
      host.endsWith('.x.com') ||
      host.endsWith('.twitter.com');
    const isReddit = host === 'reddit.com' || host.endsWith('.reddit.com');

    const keysToDelete: string[] = [];
    for (const key of parsed.searchParams.keys()) {
      const lower = key.toLowerCase();
      if (
        lower.startsWith('utm_') ||
        GLOBAL_TRACKING_PARAM_EXACT.has(lower) ||
        (isX && X_TRACKING_PARAMS.has(lower)) ||
        (isReddit && REDDIT_TRACKING_PARAMS.has(lower))
      ) {
        keysToDelete.push(key);
      }
    }
    if (keysToDelete.length === 0) {
      return rawUrl;
    }
    for (const key of keysToDelete) {
      parsed.searchParams.delete(key);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}
