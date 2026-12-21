import {
  BrowserWindow,
  clipboard,
  dialog,
  Menu,
  nativeImage,
  shell,
} from 'electron';
import * as fs from 'node:fs/promises';
import type { AccountProfile, ServiceKind } from '../shared/types';
import {
  getAccountService,
  normalizeInstanceOrigin,
  stripTrackingParams,
} from '../shared/types';

export function detectServiceFromUrl(
  rawUrl: string,
  accounts: AccountProfile[]
): ServiceKind | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (
      parsed.hostname === 'x.com' ||
      parsed.hostname === 'twitter.com' ||
      parsed.hostname.endsWith('.x.com') ||
      parsed.hostname.endsWith('.twitter.com')
    ) {
      return 'x';
    }
    if (parsed.hostname === 'bsky.app' || parsed.hostname.endsWith('.bsky.app')) {
      return 'bluesky';
    }
    if (
      parsed.hostname === 'threads.net' ||
      parsed.hostname === 'threads.com' ||
      parsed.hostname.endsWith('.threads.net') ||
      parsed.hostname.endsWith('.threads.com')
    ) {
      return 'threads';
    }
    if (
      parsed.hostname === 'instagram.com' ||
      parsed.hostname.endsWith('.instagram.com')
    ) {
      return 'instagram';
    }
    if (
      parsed.hostname === 'reddit.com' ||
      parsed.hostname.endsWith('.reddit.com')
    ) {
      return 'reddit';
    }
    if (
      parsed.hostname === 'tumblr.com' ||
      parsed.hostname.endsWith('.tumblr.com')
    ) {
      return 'tumblr';
    }
    for (const account of accounts) {
      const svc = getAccountService(account);
      if (svc === 'mastodon' || svc === 'misskey') {
        const originHost = new URL(
          normalizeInstanceOrigin(svc, account.instanceUrl)
        ).hostname;
        if (parsed.hostname === originHost) {
          return svc;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function upgradeToOriginalImageUrl(rawUrl: string): {
  url: string;
  ext: string;
} {
  try {
    const parsed = new URL(rawUrl);
    let ext = 'jpg';
    const formatParam = parsed.searchParams.get('format');
    if (formatParam && /^[a-z0-9]+$/i.test(formatParam)) {
      ext = formatParam.toLowerCase();
    } else {
      const extMatch = parsed.pathname.match(/\.([a-z0-9]+)$/i);
      if (extMatch) {
        ext = extMatch[1].toLowerCase();
      } else {
        const atExtMatch = parsed.pathname.match(/@([a-z0-9]+)$/i);
        if (atExtMatch) {
          ext = atExtMatch[1].toLowerCase();
        }
      }
    }
    if (parsed.hostname === 'pbs.twimg.com' && parsed.pathname.startsWith('/media/')) {
      parsed.searchParams.set('name', 'orig');
      return { url: parsed.toString(), ext };
    }
    if (
      parsed.hostname === 'cdn.bsky.app' &&
      parsed.pathname.includes('/img/feed_thumbnail/')
    ) {
      parsed.pathname = parsed.pathname.replace(
        '/img/feed_thumbnail/',
        '/img/feed_fullsize/'
      );
      return { url: parsed.toString(), ext };
    }
    if (parsed.hostname === 'preview.redd.it') {
      const redditFile = parsed.pathname.match(/\/([^/]+\.(?:jpg|jpeg|png|webp|gif))$/i);
      if (redditFile) {
        const directUrl = `https://i.redd.it/${redditFile[1]}`;
        const directExt = redditFile[1].split('.').pop()?.toLowerCase() ?? ext;
        return { url: directUrl, ext: directExt };
      }
    }
    if (parsed.hostname.endsWith('.media.tumblr.com')) {
      if (/\/s\d+x\d+\//.test(parsed.pathname)) {
        parsed.pathname = parsed.pathname.replace(/\/s\d+x\d+\//, '/s2048x3072/');
        return { url: parsed.toString(), ext };
      }
      if (/_(?:250|400|500|540|640)\.(?:jpg|jpeg|png|webp|gif)$/i.test(parsed.pathname)) {
        parsed.pathname = parsed.pathname.replace(
          /_(?:250|400|500|540|640)(\.(?:jpg|jpeg|png|webp|gif))$/i,
          '_1280$1'
        );
        return { url: parsed.toString(), ext };
      }
    }
    return { url: rawUrl, ext };
  } catch {
    return { url: rawUrl, ext: 'jpg' };
  }
}

function getImageFilePrefix(service: ServiceKind | null): string {
  switch (service) {
    case 'x':
      return 'x-image';
    case 'bluesky':
      return 'bsky-image';
    case 'threads':
      return 'threads-image';
    case 'mastodon':
      return 'mastodon-image';
    case 'misskey':
      return 'misskey-image';
    case 'instagram':
      return 'instagram-image';
    case 'reddit':
      return 'reddit-image';
    case 'tumblr':
      return 'tumblr-image';
    default:
      return 'sns-image';
  }
}

async function copyImageToClipboard(
  contents: Electron.WebContents,
  rawImageUrl: string,
  x: number,
  y: number
): Promise<void> {
  const { url: origUrl } = upgradeToOriginalImageUrl(rawImageUrl);
  const urlsToTry = origUrl !== rawImageUrl ? [origUrl, rawImageUrl] : [rawImageUrl];
  for (const targetUrl of urlsToTry) {
    try {
      const response = await contents.session.fetch(targetUrl);
      if (!response.ok) {
        continue;
      }
      const arrayBuffer = await response.arrayBuffer();
      const image = nativeImage.createFromBuffer(Buffer.from(arrayBuffer));
      if (!image.isEmpty()) {
        const electronClipboard = clipboard as unknown as {
          writeImage?: (img: typeof image) => void;
        };
        if (typeof electronClipboard.writeImage === 'function') {
          electronClipboard.writeImage(image);
          return;
        }
      }
    } catch {
      // Try next fallback
    }
  }
  if (!contents.isDestroyed()) {
    contents.copyImageAt(x, y);
  }
}

const MAX_IMAGE_SAVE_BYTES = 50 * 1024 * 1024;

function isAllowedImageHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSupportedImageBuffer(buf: Buffer): boolean {
  if (buf.length < 4) {
    return false;
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return true;
  }
  // PNG
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return true;
  }
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return true;
  }
  // WebP (RIFF....WEBP)
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return true;
  }
  // AVIF / HEIF (....ftyp)
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return true;
  }
  // BMP / ICO
  if ((buf[0] === 0x42 && buf[1] === 0x4d) || (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00)) {
    return true;
  }
  return false;
}

export async function saveImageUrlWithDialog(
  rawImageUrl: string,
  serviceHint: ServiceKind | null,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url)
): Promise<boolean> {
  if (!isAllowedImageHttpUrl(rawImageUrl)) {
    throw new Error('Invalid image URL protocol');
  }
  const { url: origUrl, ext } = upgradeToOriginalImageUrl(rawImageUrl);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const prefix = getImageFilePrefix(serviceHint);
  const saveResult = await dialog.showSaveDialog({
    title: '画像を原寸で保存',
    defaultPath: `${prefix}-${stamp}.${ext}`,
    filters: [
      { name: 'Images', extensions: [ext, 'jpg', 'jpeg', 'png', 'webp', 'gif'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (saveResult.canceled || !saveResult.filePath) {
    return false;
  }
  const candidates = origUrl !== rawImageUrl ? [origUrl, rawImageUrl] : [rawImageUrl];
  let lastStatus = 0;
  for (const candidateUrl of candidates) {
    if (!isAllowedImageHttpUrl(candidateUrl)) {
      continue;
    }
    const response = await fetcher(candidateUrl);
    if (response.ok) {
      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (
        contentType &&
        !contentType.startsWith('image/') &&
        !contentType.startsWith('application/octet-stream')
      ) {
        lastStatus = 415;
        continue;
      }
      const contentLength = Number(response.headers.get('content-length') ?? '0');
      if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_SAVE_BYTES) {
        throw new Error('Image exceeds maximum allowed size (50 MB)');
      }
      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_SAVE_BYTES) {
        throw new Error('Image size is invalid or exceeds 50 MB');
      }
      const imageBytes = Buffer.from(arrayBuffer);
      if (!isSupportedImageBuffer(imageBytes)) {
        lastStatus = 415;
        continue;
      }
      await fs.writeFile(saveResult.filePath, imageBytes);
      return true;
    }
    lastStatus = response.status;
  }
  throw new Error(`Failed to fetch image (${lastStatus})`);
}

export async function copyImageUrlToClipboard(
  rawImageUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url)
): Promise<boolean> {
  const { url: origUrl } = upgradeToOriginalImageUrl(rawImageUrl);
  const candidates = origUrl !== rawImageUrl ? [origUrl, rawImageUrl] : [rawImageUrl];
  for (const candidateUrl of candidates) {
    try {
      const response = await fetcher(candidateUrl);
      if (!response.ok) {
        continue;
      }
      const buf = Buffer.from(await response.arrayBuffer());
      const img = nativeImage.createFromBuffer(buf);
      if (!img.isEmpty()) {
        const electronClipboard = clipboard as unknown as {
          writeImage?: (image: typeof img) => void;
        };
        if (typeof electronClipboard.writeImage === 'function') {
          electronClipboard.writeImage(img);
          return true;
        }
      }
    } catch {
      // Try fallback candidate
    }
  }
  return false;
}

async function openPostImagesInGallery(
  contents: Electron.WebContents,
  primaryWindow: BrowserWindow | null,
  clickedSrcUrl: string,
  x: number,
  y: number,
  serviceHint: ServiceKind | null,
  isSafeExternalUrl: (rawUrl: string) => boolean
): Promise<void> {
  if (!primaryWindow || primaryWindow.isDestroyed()) {
    return;
  }
  const clickedUpgraded = upgradeToOriginalImageUrl(clickedSrcUrl).url;
  let rawUrls: string[] = [clickedSrcUrl];

  if (!contents.isDestroyed()) {
    try {
      const extracted = await contents.executeJavaScript(
        `(() => {
          const el = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)});
          const container = el && typeof el.closest === 'function'
            ? el.closest('article[data-testid="tweet"], [data-testid^="feedItem-"], [data-testid^="postThreadItem-"], article, [role="dialog"]')
            : null;
          if (!container) return [];
          const imgs = Array.from(container.querySelectorAll('img'));
          const urls = [];
          for (const img of imgs) {
            const src = img.currentSrc || img.src || '';
            if (!src || !/^https?:/i.test(src)) continue;
            const rect = img.getBoundingClientRect();
            if (rect.width < 64 || rect.height < 64) continue;
            if (/profile_images|emoji|avatar|twemoji/i.test(src)) continue;
            urls.push(src);
          }
          return urls;
        })();`
      );
      if (Array.isArray(extracted) && extracted.length > 0) {
        rawUrls = extracted.filter(
          (u): u is string => typeof u === 'string' && isSafeExternalUrl(u)
        );
      }
    } catch {
      // Fallback to clicked image only
    }
  }

  const deduped: string[] = [];
  const fallbackImages: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawUrls) {
    const upgraded = upgradeToOriginalImageUrl(raw).url;
    if (!seen.has(upgraded)) {
      seen.add(upgraded);
      deduped.push(upgraded);
      fallbackImages.push(raw);
    }
  }
  if (!seen.has(clickedUpgraded)) {
    deduped.unshift(clickedUpgraded);
    fallbackImages.unshift(clickedSrcUrl);
  }
  const initialIndex = Math.max(0, deduped.indexOf(clickedUpgraded));
  primaryWindow.webContents.send('media:openGallery', {
    images: deduped,
    fallbackImages,
    initialIndex,
    service: serviceHint,
    webContentsId: contents.id,
  });
}

async function saveImageWithDialog(
  contents: Electron.WebContents,
  rawImageUrl: string,
  serviceHint: ServiceKind | null
): Promise<void> {
  const targetSession = contents.session;
  await saveImageUrlWithDialog(rawImageUrl, serviceHint, (url) =>
    targetSession.fetch(url)
  );
}

export interface WebviewContextMenuOptions {
  contents: Electron.WebContents;
  params: Electron.ContextMenuParams;
  accounts: AccountProfile[];
  primaryWindow: BrowserWindow | null;
  isSafeExternalUrl: (rawUrl: string) => boolean;
}

async function copyPostAsMarkdownQuote(
  contents: Electron.WebContents,
  x: number,
  y: number,
  fallbackUrl: string
): Promise<void> {
  if (contents.isDestroyed()) {
    return;
  }
  try {
    const extracted = (await contents.executeJavaScript(
      `(() => {
        const el = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)});
        const post = el && typeof el.closest === 'function'
          ? el.closest('article[data-testid="tweet"], [data-testid^="feedItem-"], [data-testid^="postThreadItem-"], article, .status__wrapper, shreddit-post')
          : null;
        if (!post) return null;
        const bodyNodes = post.querySelectorAll('[data-testid="tweetText"], [data-testid="postText"], .status__content, [slot="text-body"], p');
        const text = (bodyNodes.length > 0
          ? Array.from(bodyNodes).map((n) => n.textContent || '').join('\\n')
          : post.textContent || ''
        ).replace(/\\n{3,}/g, '\\n\\n').trim();
        const link = post.querySelector('a[href*="/status/"], a[href*="/post/"], a[href*="/comments/"], time')?.closest('a')
          || post.querySelector('a[href*="/status/"], a[href*="/post/"]');
        const href = link && link instanceof HTMLAnchorElement ? link.href : '';
        return { text, href };
      })();`
    )) as { text?: string; href?: string } | null;
    const rawUrl = extracted?.href || fallbackUrl;
    const cleanUrl = rawUrl ? stripTrackingParams(rawUrl) : '';
    const body = (extracted?.text ?? '').trim();
    if (!body && !cleanUrl) {
      return;
    }
    const quotedBody = body
      ? body
          .split(/\r?\n/)
          .map((line) => `> ${line}`)
          .join('\n')
      : '';
    const markdown = [quotedBody, cleanUrl ? `> — ${cleanUrl}` : '']
      .filter(Boolean)
      .join('\n');
    clipboard.writeText(markdown);
  } catch {
    // Ignore transient extraction failure
  }
}

async function sendPostToReadLater(
  contents: Electron.WebContents,
  primaryWindow: BrowserWindow | null,
  x: number,
  y: number,
  fallbackUrl: string,
  serviceHint: ServiceKind | null,
  preferExplicitLink: boolean,
  accounts: AccountProfile[]
): Promise<void> {
  if (!primaryWindow || primaryWindow.isDestroyed()) {
    return;
  }
  let targetUrl = fallbackUrl;
  let resolvedService = serviceHint;
  let snippet = '';
  if (!contents.isDestroyed()) {
    try {
      const extracted = (await contents.executeJavaScript(
        `(() => {
          const el = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)});
          const post = el && typeof el.closest === 'function'
            ? el.closest('article[data-testid="tweet"], [data-testid^="feedItem-"], [data-testid^="postThreadItem-"], article, .status__wrapper, shreddit-post')
            : null;
          if (!post) return null;
          const bodyNodes = post.querySelectorAll('[data-testid="tweetText"], [data-testid="postText"], .status__content, [slot="text-body"], p');
          const text = (bodyNodes.length > 0
            ? Array.from(bodyNodes).map((n) => n.textContent || '').join(' ')
            : post.textContent || ''
          ).replace(/\\s+/g, ' ').trim();
          const link = post.querySelector('a[href*="/status/"], a[href*="/post/"], a[href*="/comments/"], time')?.closest('a')
            || post.querySelector('a[href*="/status/"], a[href*="/post/"]');
          const href = link && link instanceof HTMLAnchorElement ? link.href : '';
          return { text, href };
        })();`
      )) as { text?: string; href?: string } | null;
      if (!preferExplicitLink && extracted?.href && isAllowedImageHttpUrl(extracted.href)) {
        targetUrl = extracted.href;
        resolvedService = detectServiceFromUrl(targetUrl, accounts);
      }
      if (extracted?.text) {
        snippet = extracted.text.slice(0, 140);
      }
    } catch {
      // Fallback to URL only
    }
  }
  const cleanUrl = stripTrackingParams(targetUrl);
  let title = snippet.slice(0, 48) || cleanUrl;
  try {
    if (!snippet) {
      const parsed = new URL(cleanUrl);
      title = `${parsed.hostname}${parsed.pathname}`.slice(0, 48);
    }
  } catch {
    // Keep cleanUrl
  }
  primaryWindow.webContents.send('readLater:add', {
    url: cleanUrl,
    title,
    snippet: snippet || undefined,
    service: resolvedService,
  });
}

export function popupWebviewContextMenu(options: WebviewContextMenuOptions): void {
  const { contents, params, accounts, primaryWindow, isSafeExternalUrl } = options;
  const menuItems: Electron.MenuItemConstructorOptions[] = [];

  if (params.isEditable) {
    menuItems.push(
      { label: '切り取り', role: 'cut', enabled: params.editFlags.canCut },
      { label: 'コピー', role: 'copy', enabled: params.editFlags.canCopy },
      { label: '貼り付け', role: 'paste', enabled: params.editFlags.canPaste },
      { label: 'すべて選択', role: 'selectAll' },
      { type: 'separator' }
    );
  } else if (params.selectionText.trim().length > 0) {
    menuItems.push(
      {
        label: '選択テキストをコピー',
        click: () => clipboard.writeText(params.selectionText),
      },
      { type: 'separator' }
    );
  }

  if (params.mediaType === 'image' && isSafeExternalUrl(params.srcURL)) {
    const { url: origUrl } = upgradeToOriginalImageUrl(params.srcURL);
    const imageServiceHint = params.pageURL
      ? detectServiceFromUrl(params.pageURL, accounts)
      : null;
    menuItems.push(
      {
        label: 'ギャラリーで拡大表示',
        click: () => {
          void openPostImagesInGallery(
            contents,
            primaryWindow,
            params.srcURL,
            params.x,
            params.y,
            imageServiceHint,
            isSafeExternalUrl
          ).catch(() => {});
        },
      },
      {
        label: '画像をコピー',
        click: () => {
          void copyImageToClipboard(
            contents,
            params.srcURL,
            params.x,
            params.y
          ).catch(() => {});
        },
      },
      {
        label: '画像を原寸で保存…',
        click: () => {
          void saveImageWithDialog(contents, params.srcURL, imageServiceHint).catch(
            () => {}
          );
        },
      },
      {
        label: '画像 URL をコピー',
        click: () => clipboard.writeText(origUrl),
      },
      { type: 'separator' }
    );
  }

  if (params.linkURL && isSafeExternalUrl(params.linkURL)) {
    const cleanLinkUrl = stripTrackingParams(params.linkURL);
    menuItems.push(
      {
        label:
          cleanLinkUrl !== params.linkURL
            ? 'リンクをコピー（クリーン URL）'
            : 'リンクをコピー',
        click: () => clipboard.writeText(cleanLinkUrl),
      },
      {
        label: 'リンクを外部ブラウザで開く',
        click: () => {
          void shell.openExternal(params.linkURL);
        },
      }
    );
  }

  const linkService = params.linkURL
    ? detectServiceFromUrl(params.linkURL, accounts)
    : null;
  const pageService = params.pageURL
    ? detectServiceFromUrl(params.pageURL, accounts)
    : null;
  const openTargetUrl = linkService
    ? params.linkURL
    : pageService
      ? params.pageURL
      : null;
  const openTargetService = linkService ?? pageService;

  if (openTargetUrl && openTargetService) {
    const matchingAccounts = accounts.filter(
      (account) => getAccountService(account) === openTargetService
    );
    if (matchingAccounts.length > 0) {
      menuItems.push({
        label: linkService
          ? 'このリンクを別アカウントで開く'
          : 'このページを別アカウントで開く',
        submenu: matchingAccounts.map((account) => ({
          label: account.handle ? `${account.name} (@${account.handle})` : account.name,
          click: () => {
            if (primaryWindow && !primaryWindow.isDestroyed()) {
              primaryWindow.webContents.send('column:openUrlInAccount', {
                accountId: account.id,
                url: openTargetUrl,
              });
            }
          },
        })),
      });
    }
  }

  if (menuItems.length > 0 && menuItems[menuItems.length - 1].type !== 'separator') {
    menuItems.push({ type: 'separator' });
  }

  if (params.pageURL && isSafeExternalUrl(params.pageURL)) {
    const cleanPageUrl = stripTrackingParams(params.pageURL);
    const hasExplicitLink = Boolean(params.linkURL && isSafeExternalUrl(params.linkURL));
    const readLaterUrl = hasExplicitLink ? params.linkURL : params.pageURL;
    const readLaterService = detectServiceFromUrl(readLaterUrl, accounts);
    menuItems.push(
      {
        label: 'あとで読むに保存',
        click: () => {
          void sendPostToReadLater(
            contents,
            primaryWindow,
            params.x,
            params.y,
            readLaterUrl,
            readLaterService,
            hasExplicitLink,
            accounts
          );
        },
      },
      {
        label: 'このポストを Markdown 引用でコピー',
        click: () => {
          void copyPostAsMarkdownQuote(contents, params.x, params.y, params.pageURL);
        },
      },
      {
        label:
          cleanPageUrl !== params.pageURL
            ? 'ページ URL をコピー（クリーン URL）'
            : 'ページ URL をコピー',
        click: () => clipboard.writeText(cleanPageUrl),
      }
    );
  }

  menuItems.push(
    {
      label: '戻る',
      enabled: contents.navigationHistory.canGoBack(),
      click: () => {
        if (!contents.isDestroyed()) {
          contents.navigationHistory.goBack();
        }
      },
    },
    {
      label: '再読み込み',
      click: () => {
        if (!contents.isDestroyed()) {
          contents.reload();
        }
      },
    }
  );

  const menu = Menu.buildFromTemplate(menuItems);
  menu.popup({ window: primaryWindow ?? undefined });
}
