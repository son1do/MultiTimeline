import type { RssFeedItem, RssFeedResult } from '../shared/types';

const XML_ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(
      /&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([0-9a-fA-F]+));/g,
      (match, named?: string, dec?: string, hex?: string) => {
        if (named) {
          return XML_ENTITY_MAP[named] ?? match;
        }
        if (dec) {
          const code = Number(dec);
          return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
            ? String.fromCodePoint(code)
            : match;
        }
        if (hex) {
          const code = Number.parseInt(hex, 16);
          return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
            ? String.fromCodePoint(code)
            : match;
        }
        return match;
      }
    );
}

function stripHtmlTags(raw: string): string {
  return decodeXmlEntities(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagContent(xml: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const match = regex.exec(xml);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return '';
}

function extractAtomLink(entryXml: string): string {
  const alternate =
    /<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(
      entryXml
    ) ??
    /<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["'][^>]*\/?>/i.exec(
      entryXml
    );
  if (alternate?.[1]) {
    return decodeXmlEntities(alternate[1]).trim();
  }
  const anyHref = /<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(entryXml);
  if (anyHref?.[1]) {
    return decodeXmlEntities(anyHref[1]).trim();
  }
  return stripHtmlTags(extractTagContent(entryXml, ['link']));
}

const MAX_RSS_RESPONSE_BYTES = 2 * 1024 * 1024;

function isBlockedRssHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

async function readTextWithLimit(response: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(response.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error('フィードサイズが上限 (2MB) を超えています');
  }
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('フィードサイズが上限 (2MB) を超えています');
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error('フィードサイズが上限 (2MB) を超えています');
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks).toString('utf8');
}

function resolveFeedItemUrl(rawLink: string, baseUrl?: string): string {
  const trimmed = rawLink.trim();
  if (!trimmed) {
    return '';
  }
  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    return resolved.protocol === 'https:' || resolved.protocol === 'http:'
      ? resolved.toString()
      : '';
  } catch {
    return '';
  }
}

function extractItemThumbnail(
  block: string,
  rawSummary: string,
  baseUrl?: string
): string | undefined {
  const candidates = [
    /<media:thumbnail[^>]*url=["']([^"']+)["'][^>]*\/?>/i.exec(block)?.[1],
    /<media:content[^>]*url=["']([^"']+)["'][^>]*(?:medium=["']image["']|type=["']image\/[^"']+["'])[^>]*\/?>/i.exec(
      block
    )?.[1],
    /<enclosure[^>]*url=["']([^"']+)["'][^>]*type=["']image\/[^"']+["'][^>]*\/?>/i.exec(
      block
    )?.[1],
    /<enclosure[^>]*type=["']image\/[^"']+["'][^>]*url=["']([^"']+)["'][^>]*\/?>/i.exec(
      block
    )?.[1],
    /<img[^>]*src=["']([^"']+)["'][^>]*>/i.exec(decodeXmlEntities(rawSummary))?.[1],
  ];
  for (const raw of candidates) {
    if (!raw) {
      continue;
    }
    const resolved = resolveFeedItemUrl(decodeXmlEntities(raw), baseUrl);
    if (resolved) {
      return resolved;
    }
  }
  return undefined;
}

function discoverFeedUrlFromHtml(html: string, baseUrl: string): string | null {
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    if (!/\brel=["'][^"']*alternate[^"']*["']/i.test(tag)) {
      continue;
    }
    if (!/\btype=["']application\/(?:rss\+xml|atom\+xml|feed\+json|xml)["']/i.test(tag)) {
      continue;
    }
    const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(tag);
    if (!hrefMatch?.[1]) {
      continue;
    }
    const resolved = resolveFeedItemUrl(decodeXmlEntities(hrefMatch[1]), baseUrl);
    if (resolved) {
      return resolved;
    }
  }
  return null;
}

export function parseRssOrAtomXml(
  xml: string,
  fallbackTitle: string,
  baseUrl?: string
): RssFeedResult {
  const isAtom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const blockRegex = isAtom
    ? /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi
    : /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;

  const headerPart = xml.split(isAtom ? /<entry[\s>]/i : /<item[\s>]/i)[0] ?? '';
  const feedTitle =
    stripHtmlTags(extractTagContent(headerPart, ['title'])) || fallbackTitle;

  const items: RssFeedItem[] = [];
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(xml)) !== null && items.length < 50) {
    const block = match[1];
    const title = stripHtmlTags(extractTagContent(block, ['title'])) || '(無題)';
    const rawLink = isAtom
      ? extractAtomLink(block)
      : stripHtmlTags(extractTagContent(block, ['link', 'guid']));
    const link = resolveFeedItemUrl(rawLink, baseUrl);
    const publishedAt = stripHtmlTags(
      extractTagContent(block, ['pubDate', 'published', 'updated', 'dc:date'])
    );
    const rawSummary = extractTagContent(block, [
      'description',
      'summary',
      'content:encoded',
      'content',
    ]);
    const summary = stripHtmlTags(rawSummary).slice(0, 180);
    const thumbnailUrl = extractItemThumbnail(block, rawSummary, baseUrl);

    if (link) {
      items.push({
        title,
        link,
        publishedAt: publishedAt || undefined,
        summary: summary || undefined,
        ...(thumbnailUrl ? { thumbnailUrl } : {}),
      });
    }
  }

  return {
    feedTitle,
    items,
    fetchedAt: Date.now(),
  };
}

export async function fetchRssFeedFromUrl(rawUrl: string): Promise<RssFeedResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Unsupported protocol');
    }
    if (isBlockedRssHost(parsed.hostname)) {
      throw new Error('ローカルまたはプライベートアドレスは取得できません');
    }
  } catch (err) {
    return {
      feedTitle: rawUrl,
      items: [],
      fetchedAt: Date.now(),
      error:
        err instanceof Error && err.message.includes('ローカル')
          ? err.message
          : '有効な RSS / Atom URL ではありません',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MultiTimeline/RSS (+https://github.com/son1do/MultiTimeline)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    if (response.url) {
      try {
        const finalUrl = new URL(response.url);
        if (isBlockedRssHost(finalUrl.hostname)) {
          throw new Error('リダイレクト先がローカルまたはプライベートアドレスのため中止しました');
        }
      } catch (redirectErr) {
        if (redirectErr instanceof Error && redirectErr.message.includes('リダイレクト')) {
          throw redirectErr;
        }
      }
    }
    const xml = await readTextWithLimit(response, MAX_RSS_RESPONSE_BYTES);
    const finalBaseUrl = response.url || parsed.toString();
    const initialParsed = parseRssOrAtomXml(xml, parsed.hostname, finalBaseUrl);
    if (initialParsed.items.length > 0) {
      return initialParsed;
    }

    // Auto-discover RSS / Atom link when user passes a blog or site homepage HTML URL
    const discoveredUrl = discoverFeedUrlFromHtml(xml, finalBaseUrl);
    if (discoveredUrl && discoveredUrl !== finalBaseUrl) {
      const discoveredParsed = new URL(discoveredUrl);
      if (!isBlockedRssHost(discoveredParsed.hostname)) {
        const feedRes = await fetch(discoveredUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'MultiTimeline/RSS (+https://github.com/son1do/MultiTimeline)',
            Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
          },
        });
        if (feedRes.ok) {
          const feedFinalUrl = feedRes.url || discoveredUrl;
          if (!isBlockedRssHost(new URL(feedFinalUrl).hostname)) {
            const feedXml = await readTextWithLimit(feedRes, MAX_RSS_RESPONSE_BYTES);
            return parseRssOrAtomXml(feedXml, discoveredParsed.hostname, feedFinalUrl);
          }
        }
      }
    }
    return initialParsed;
  } catch (err) {
    return {
      feedTitle: parsed.hostname,
      items: [],
      fetchedAt: Date.now(),
      error:
        err instanceof Error
          ? `フィード取得に失敗しました (${err.message})`
          : 'フィード取得に失敗しました',
    };
  } finally {
    clearTimeout(timeout);
  }
}
