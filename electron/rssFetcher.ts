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

export function parseRssOrAtomXml(xml: string, fallbackTitle: string): RssFeedResult {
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
    const link = isAtom
      ? extractAtomLink(block)
      : stripHtmlTags(extractTagContent(block, ['link', 'guid']));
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

    if (link && /^https?:\/\//i.test(link)) {
      items.push({
        title,
        link,
        publishedAt: publishedAt || undefined,
        summary: summary || undefined,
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
  } catch {
    return {
      feedTitle: rawUrl,
      items: [],
      fetchedAt: Date.now(),
      error: '有効な RSS / Atom URL ではありません',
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
    const xml = await response.text();
    return parseRssOrAtomXml(xml, parsed.hostname);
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
