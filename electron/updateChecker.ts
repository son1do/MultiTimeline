import { app, shell } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { AppUpdateInfo, UpdateDownloadProgress } from '../shared/types';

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
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const latestVersion = (data.tag_name ?? currentVersion).replace(/^v/i, '');
    const releaseUrl =
      typeof data.html_url === 'string' && data.html_url.startsWith('https://')
        ? data.html_url
        : GITHUB_RELEASES_FALLBACK_URL;
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const preferPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
    const preferredAsset =
      assets.find(
        (asset) =>
          typeof asset.name === 'string' &&
          typeof asset.browser_download_url === 'string' &&
          (preferPortable
            ? /portable.*\.exe$/i.test(asset.name)
            : /setup.*\.exe$/i.test(asset.name))
      ) ??
      assets.find(
        (asset) =>
          typeof asset.name === 'string' &&
          typeof asset.browser_download_url === 'string' &&
          /\.exe$/i.test(asset.name)
      );
    return {
      currentVersion,
      latestVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      releaseUrl,
      ...(preferredAsset?.browser_download_url
        ? {
            downloadUrl: preferredAsset.browser_download_url,
            assetName: preferredAsset.name,
          }
        : {}),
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

function isAllowedReleaseAssetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    return (
      parsed.hostname === 'github.com' ||
      parsed.hostname === 'objects.githubusercontent.com' ||
      parsed.hostname === 'release-assets.githubusercontent.com'
    );
  } catch {
    return false;
  }
}

let activeDownloadPromise: Promise<UpdateDownloadProgress> | null = null;

export async function downloadAndLaunchUpdate(
  downloadUrl: string,
  assetName: string | undefined,
  onProgress: (progress: UpdateDownloadProgress) => void
): Promise<UpdateDownloadProgress> {
  if (activeDownloadPromise) {
    return activeDownloadPromise;
  }

  if (!isAllowedReleaseAssetUrl(downloadUrl)) {
    const errProgress: UpdateDownloadProgress = {
      status: 'error',
      receivedBytes: 0,
      totalBytes: 0,
      percent: 0,
      error: '許可されていないダウンロード URL です',
    };
    onProgress(errProgress);
    return errProgress;
  }

  const downloadTask = (async (): Promise<UpdateDownloadProgress> => {

  const rawSafeName = (assetName || 'MultiTimeline-Update.exe')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '');
  const safeName =
    rawSafeName && rawSafeName !== '.' && rawSafeName !== '..'
      ? rawSafeName
      : 'MultiTimeline-Update.exe';
  const destPath = path.join(app.getPath('downloads'), safeName);
  const partPath = `${destPath}.part`;

  try {
    const response = await fetch(downloadUrl, {
      headers: {
        'User-Agent': `MultiTimeline/${app.getVersion()}`,
      },
    });
    if (!response.ok || !response.body) {
      throw new Error(`HTTP ${response.status}`);
    }
    if (response.url && !isAllowedReleaseAssetUrl(response.url)) {
      throw new Error('許可されていないリダイレクト先です');
    }
    const totalBytes = Number.parseInt(
      response.headers.get('content-length') ?? '0',
      10
    ) || 0;

    const reader = response.body.getReader();
    const writer = fs.createWriteStream(partPath);
    let writerError: Error | null = null;
    const writerClosed = new Promise<void>((resolve, reject) => {
      writer.on('error', (err) => {
        writerError = err;
        reject(err);
      });
      writer.on('close', () => {
        if (writerError) {
          reject(writerError);
        } else {
          resolve();
        }
      });
    });
    writerClosed.catch(() => {});
    let receivedBytes = 0;
    let lastEmitAt = 0;
    let finalDestPath = destPath;

    const renameWithRetry = async (src: string, target: string): Promise<string> => {
      const delays = [150, 350, 700, 1200];
      let lastErr: unknown = null;
      for (let attempt = 0; attempt <= delays.length; attempt += 1) {
        try {
          await fs.promises.rename(src, target);
          return target;
        } catch (err) {
          lastErr = err;
          const code = (err as NodeJS.ErrnoException)?.code;
          if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') {
            throw err;
          }
          if (attempt < delays.length) {
            await new Promise((r) => setTimeout(r, delays[attempt]));
          }
        }
      }

      // If existing destination is locked on Windows, fall back to a unique filename
      const ext = path.extname(target);
      const base = target.slice(0, target.length - ext.length);
      for (let suffix = 1; suffix <= 5; suffix += 1) {
        const altPath = `${base}-${suffix}${ext}`;
        try {
          await fs.promises.rename(src, altPath);
          return altPath;
        } catch {
          // Try next suffix
        }
      }
      throw lastErr;
    };

    try {
      for (;;) {
        if (writerError) {
          throw writerError;
        }
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        if (value) {
          const ok = writer.write(Buffer.from(value));
          if (!ok) {
            await new Promise<void>((resolve, reject) => {
              const cleanup = () => {
                writer.off('drain', onDrain);
                writer.off('error', onError);
                writer.off('close', onClose);
              };
              const onDrain = () => {
                cleanup();
                resolve();
              };
              const onError = (err: Error) => {
                cleanup();
                reject(err);
              };
              const onClose = () => {
                cleanup();
                reject(writerError ?? new Error('Write stream closed unexpectedly'));
              };
              writer.once('drain', onDrain);
              writer.once('error', onError);
              writer.once('close', onClose);
            });
          }
          receivedBytes += value.byteLength;
          const now = Date.now();
          if (now - lastEmitAt >= 120) {
            lastEmitAt = now;
            onProgress({
              status: 'downloading',
              receivedBytes,
              totalBytes,
              percent:
                totalBytes > 0
                  ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100))
                  : 0,
            });
          }
        }
      }
      writer.end();
      await writerClosed;
      finalDestPath = await renameWithRetry(partPath, destPath);
    } catch (err) {
      await reader.cancel().catch(() => {});
      writer.destroy();
      await writerClosed.catch(() => {});
      await fs.promises.unlink(partPath).catch(() => {});
      throw err;
    }

    if (/portable/i.test(safeName)) {
      shell.showItemInFolder(finalDestPath);
    } else {
      const openError = await shell.openPath(finalDestPath);
      if (openError) {
        throw new Error(openError);
      }
    }

    const readyProgress: UpdateDownloadProgress = {
      status: 'ready',
      receivedBytes,
      totalBytes: totalBytes || receivedBytes,
      percent: 100,
      filePath: finalDestPath,
    };
    onProgress(readyProgress);
    return readyProgress;
  } catch (err) {
    const errProgress: UpdateDownloadProgress = {
      status: 'error',
      receivedBytes: 0,
      totalBytes: 0,
      percent: 0,
      error:
        err instanceof Error
          ? `ダウンロードに失敗しました (${err.message})`
          : 'ダウンロードに失敗しました',
    };
    onProgress(errProgress);
    return errProgress;
  }
  })();

  activeDownloadPromise = downloadTask;
  try {
    return await downloadTask;
  } finally {
    if (activeDownloadPromise === downloadTask) {
      activeDownloadPromise = null;
    }
  }
}
