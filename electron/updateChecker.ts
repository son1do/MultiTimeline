import { app } from 'electron';
import type { AppUpdateInfo } from '../shared/types';

const GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/son1do/MultiTimeline/releases/latest';
const GITHUB_RELEASES_FALLBACK_URL =
  'https://github.com/son1do/MultiTimeline/releases/latest';

function compareSemver(a: string, b: string): number {
  const split = (v: string) => {
    const cleaned = v.trim().replace(/^v/i, '');
    const [core, ...rest] = cleaned.split('-');
    return {
      nums: core.split('.').map((part) => Number.parseInt(part, 10) || 0),
      pre: rest.join('-'),
    };
  };
  const pa = split(a);
  const pb = split(b);
  const len = Math.max(pa.nums.length, pb.nums.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa.nums[i] ?? 0) - (pb.nums[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  if (!pa.pre && !pb.pre) {
    return 0;
  }
  if (!pa.pre && pb.pre) {
    return 1;
  }
  if (pa.pre && !pb.pre) {
    return -1;
  }
  return pa.pre.localeCompare(pb.pre, undefined, { numeric: true });
}

export async function checkForAppUpdate(): Promise<AppUpdateInfo> {
  const currentVersion = app.getVersion();
  const checkedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(GITHUB_RELEASES_API_URL, {
      headers: {
        'User-Agent': `MultiTimeline/${currentVersion}`,
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as {
      tag_name?: string;
      html_url?: string;
    };
    const latestVersion = (data.tag_name ?? currentVersion).replace(/^v/i, '');
    const releaseUrl =
      typeof data.html_url === 'string' && data.html_url.startsWith('https://')
        ? data.html_url
        : GITHUB_RELEASES_FALLBACK_URL;
    return {
      currentVersion,
      latestVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      releaseUrl,
      checkedAt,
    };
  } catch (err) {
    let errorMessage = '確認に失敗しました';
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        errorMessage = '接続がタイムアウトしました';
      } else if (err.message.includes('HTTP 403')) {
        errorMessage = 'API 利用制限に達しました。しばらくしてからお試しください';
      } else if (err.message.includes('HTTP 404')) {
        errorMessage = '公開リリースが見つかりませんでした';
      } else if (/HTTP 5\d\d/.test(err.message)) {
        errorMessage = 'GitHub サーバーが一時的に応答していません';
      } else if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(err.message)) {
        errorMessage = 'ネットワークに接続できませんでした';
      }
    }
    return {
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseUrl: GITHUB_RELEASES_FALLBACK_URL,
      checkedAt,
      error: errorMessage,
    };
  } finally {
    clearTimeout(timeout);
  }
}
