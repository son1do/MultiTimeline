import type { AccountProfile, ColumnViewKind, ServiceKind } from './types';

export const SERVICE_ORDER: ServiceKind[] = [
  'x',
  'bluesky',
  'threads',
  'mastodon',
  'misskey',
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
};

export function getAccountService(
  account?: Pick<AccountProfile, 'service'> | null
): ServiceKind {
  const s = account?.service;
  if (
    s === 'bluesky' ||
    s === 'threads' ||
    s === 'mastodon' ||
    s === 'misskey'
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
  }
}

export function getServiceViewPresets(
  service: ServiceKind,
  instanceUrl?: string
): Record<ColumnViewKind, { label: string; defaultUrl: string }> {
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  switch (service) {
    case 'x':
      return {
        home: { label: 'ホーム', defaultUrl: 'https://x.com/home' },
        notifications: { label: '通知', defaultUrl: 'https://x.com/notifications' },
        search: { label: '検索', defaultUrl: 'https://x.com/explore' },
        lists: { label: 'リスト', defaultUrl: 'https://x.com/i/lists' },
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
  }
}

export const VIEW_PRESETS = getServiceViewPresets('x');
