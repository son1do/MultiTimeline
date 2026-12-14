import type { AutoRefreshInterval, ServiceKind } from '../../shared/types';
import { getServiceViewPresets, normalizeInstanceOrigin } from '../../shared/types';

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

    if (!parsed.hostname.endsWith('x.com') && !parsed.hostname.endsWith('twitter.com')) {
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
