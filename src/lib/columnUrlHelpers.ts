import type { AccountProfile, AutoRefreshInterval, ServiceKind } from '../../shared/types';
import {
  getAccountService,
  getServiceViewPresets,
  normalizeInstanceOrigin,
} from '../../shared/types';

export const AUTO_REFRESH_OPTIONS: Array<{ value: AutoRefreshInterval; label: string }> = [
  { value: 0, label: 'オフ' },
  { value: 60, label: '1分ごと' },
  { value: 180, label: '3分ごと' },
  { value: 300, label: '5分ごと' },
  { value: 600, label: '10分ごと' },
];

export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  if (clamped < 60) {
    return `${clamped}秒`;
  }
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}分${String(secs).padStart(2, '0')}秒`;
}

export function normalizeServiceUrl(
  raw: string,
  service: ServiceKind,
  instanceUrl?: string
): string {
  const trimmed = raw.trim();
  const origin = normalizeInstanceOrigin(service, instanceUrl);
  const fallback = getServiceViewPresets(service, instanceUrl).home.defaultUrl;
  if (!trimmed) {
    return fallback;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }
  return `${origin}/${trimmed}`;
}

const IGNORED_PATH_PREFIXES = new Set([
  'home',
  'notifications',
  'explore',
  'search',
  'messages',
  'compose',
  'settings',
  'feeds',
  'lists',
  'i',
]);

export function extractPageHintFromUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const pathname = parsed.pathname.replace(/\/+$/, '');

    if (parsed.hostname === 'bsky.app' || parsed.hostname.endsWith('.bsky.app')) {
      if (pathname === '/search') {
        const q = parsed.searchParams.get('q')?.trim();
        return q ? `「${q}」` : null;
      }
      const profileMatch = pathname.match(
        /^\/profile\/([^/]+)(?:\/(post|feed|lists)\/([^/]+))?/
      );
      if (profileMatch) {
        const handle = profileMatch[1];
        const shortHandle = handle.endsWith('.bsky.social')
          ? handle.slice(0, -'.bsky.social'.length)
          : handle;
        if (profileMatch[2] === 'post') {
          return `@${shortHandle} · ポスト`;
        }
        if (profileMatch[2] === 'feed') {
          return `Feed · @${shortHandle}`;
        }
        if (profileMatch[2] === 'lists') {
          return `List · @${shortHandle}`;
        }
        return `@${shortHandle}`;
      }
      return null;
    }

    if (parsed.hostname === 'reddit.com' || parsed.hostname.endsWith('.reddit.com')) {
      const subMatch = pathname.match(/^\/r\/([^/]+)/);
      if (subMatch) {
        return `r/${subMatch[1]}`;
      }
      const userMatch = pathname.match(/^\/(?:u|user)\/([^/]+)/);
      if (userMatch) {
        return `u/${userMatch[1]}`;
      }
      if (pathname === '/search') {
        const q = parsed.searchParams.get('q')?.trim();
        return q ? `「${q}」` : null;
      }
      return null;
    }

    if (parsed.hostname === 'instagram.com' || parsed.hostname.endsWith('.instagram.com')) {
      const segments = pathname.split('/').filter(Boolean);
      if (
        segments.length >= 1 &&
        !['explore', 'reels', 'direct', 'accounts', 'p', 'reel', 'stories'].includes(
          segments[0].toLowerCase()
        )
      ) {
        return `@${segments[0]}`;
      }
      return null;
    }

    if (parsed.hostname === 'tumblr.com' || parsed.hostname.endsWith('.tumblr.com')) {
      const searchMatch = pathname.match(/^\/search\/([^/]+)/);
      if (searchMatch) {
        return `「${decodeURIComponent(searchMatch[1])}」`;
      }
      const segments = pathname.split('/').filter(Boolean);
      if (
        segments.length >= 1 &&
        !['dashboard', 'activity', 'explore', 'following', 'likes', 'inbox', 'new'].includes(
          segments[0].toLowerCase()
        )
      ) {
        return `@${segments[0]}`;
      }
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    const isXHost =
      host === 'x.com' ||
      host.endsWith('.x.com') ||
      host === 'twitter.com' ||
      host.endsWith('.twitter.com');
    if (!isXHost) {
      return parsed.hostname;
    }
    if (pathname === '/search') {
      const q = parsed.searchParams.get('q')?.trim();
      return q ? `「${q}」` : null;
    }
    const listMatch = pathname.match(/^\/i\/lists\/(\d+)/);
    if (listMatch) {
      return `List #${listMatch[1].slice(-4)}`;
    }
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length >= 1 && !IGNORED_PATH_PREFIXES.has(segments[0].toLowerCase())) {
      if (segments[1]?.toLowerCase() === 'status') {
        return `@${segments[0]} · ポスト`;
      }
      return `@${segments[0]}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function isMediaViewerUrl(service: ServiceKind, rawUrl: string): boolean {
  if (service !== 'x') {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    return (
      /\/status\/\d+\/(photo|video)\/\d+/i.test(parsed.pathname) ||
      /^\/i\/immersive/i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

export function areSameNormalizedUrl(a: string, b: string): boolean {
  if (a === b) {
    return true;
  }
  try {
    const ua = new URL(a);
    const ub = new URL(b);
    const normPathA = ua.pathname.replace(/\/+$/, '') || '/';
    const normPathB = ub.pathname.replace(/\/+$/, '') || '/';
    return (
      ua.protocol === ub.protocol &&
      ua.hostname.toLowerCase() === ub.hostname.toLowerCase() &&
      ua.port === ub.port &&
      normPathA === normPathB &&
      ua.search === ub.search &&
      ua.hash === ub.hash
    );
  } catch {
    return a.replace(/\/+$/, '') === b.replace(/\/+$/, '');
  }
}

export function extractDroppedUrl(dataTransfer: DataTransfer): string | null {
  const uriList = dataTransfer.getData('text/uri-list');
  const plain = dataTransfer.getData('text/plain');
  const raw = (uriList || plain || '').trim();
  if (!raw) {
    return null;
  }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // Ignore non-URL line
    }
  }
  return null;
}

export function findMatchingAccountForUrl(
  rawUrl: string,
  accounts: AccountProfile[]
): AccountProfile | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    let detectedService: ServiceKind | null = null;
    if (
      host === 'x.com' ||
      host === 'twitter.com' ||
      host.endsWith('.x.com') ||
      host.endsWith('.twitter.com')
    ) {
      detectedService = 'x';
    } else if (host === 'bsky.app' || host.endsWith('.bsky.app')) {
      detectedService = 'bluesky';
    } else if (
      host === 'threads.net' ||
      host === 'threads.com' ||
      host.endsWith('.threads.net') ||
      host.endsWith('.threads.com')
    ) {
      detectedService = 'threads';
    } else if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
      detectedService = 'instagram';
    } else if (host === 'reddit.com' || host.endsWith('.reddit.com')) {
      detectedService = 'reddit';
    } else if (host === 'tumblr.com' || host.endsWith('.tumblr.com')) {
      detectedService = 'tumblr';
    }

    if (detectedService) {
      return (
        accounts.find((account) => getAccountService(account) === detectedService) ?? null
      );
    }

    for (const account of accounts) {
      const svc = getAccountService(account);
      if (svc === 'mastodon' || svc === 'misskey') {
        const originHost = new URL(
          normalizeInstanceOrigin(svc, account.instanceUrl)
        ).hostname.toLowerCase();
        if (host === originHost) {
          return account;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}
