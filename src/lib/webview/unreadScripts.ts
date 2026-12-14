import type { ServiceKind } from '../../../shared/types';

export const SCROLL_TO_TOP_SCRIPT = `
  window.scrollTo({ top: 0, behavior: 'smooth' });
`;

export const READ_UNREAD_COUNTS_SCRIPT = `
(() => {
  const parseCountFromSelectors = (selectors) => {
    for (const selector of selectors) {
      const links = document.querySelectorAll(selector);
      for (const link of links) {
        const ariaNodes = [link, ...link.querySelectorAll('[aria-label]')];
        for (const node of ariaNodes) {
          const label = node.getAttribute('aria-label') || '';
          const match = label.match(/(\\d+)\\s*\\+?\\s*(?:件の未読|unread)/i);
          if (match) {
            return Number.parseInt(match[1], 10) || 0;
          }
        }

        const badgeCandidates = link.querySelectorAll('div[aria-live="polite"], span');
        for (const el of badgeCandidates) {
          const text = (el.textContent || '').trim();
          if (/^\\d+\\+?$/.test(text)) {
            return Number.parseInt(text.replace('+', ''), 10) || 0;
          }
        }
      }
    }
    return 0;
  };

  const pathname = window.location.pathname || '';
  const isOnNotifications = pathname.startsWith('/notifications');
  const isOnMessages = pathname.startsWith('/messages');

  const notifications = isOnNotifications
    ? 0
    : parseCountFromSelectors([
        'a[data-testid="AppTabBar_Notifications_Link"]',
        'nav a[href="/notifications"]',
        'header a[href="/notifications"]',
      ]);
  const dm = isOnMessages
    ? 0
    : parseCountFromSelectors([
        'a[data-testid="AppTabBar_DirectMessage_Link"]',
        'nav a[href="/messages"]',
        'header a[href="/messages"]',
      ]);

  return { notifications, dm };
})();
`;

export const BLUESKY_READ_UNREAD_COUNTS_SCRIPT = `
(() => {
  const pathname = window.location.pathname || '';
  const isOnNotifications = pathname.startsWith('/notifications');
  const isOnMessages = pathname.startsWith('/messages');

  const parseFromSelectors = (selectors) => {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (!el) continue;

      const ariaNodes = [el, ...el.querySelectorAll('[aria-label]')];
      for (const node of ariaNodes) {
        const label = node.getAttribute('aria-label') || '';
        const match = label.match(/(\\d+)\\s*\\+?\\s*(?:件|unread|new)/i);
        if (match) {
          return Number.parseInt(match[1], 10) || 0;
        }
      }

      const textNodes = el.querySelectorAll('div, span');
      for (const node of textNodes) {
        const text = (node.textContent || '').trim();
        if (/^\\d+\\+?$/.test(text)) {
          return Number.parseInt(text.replace('+', ''), 10) || 0;
        }
      }
    }
    return 0;
  };

  const notifications = isOnNotifications
    ? 0
    : parseFromSelectors([
        'a[href="/notifications"]',
        '[data-testid="bottomBarNotificationsBtn"]',
      ]);
  const dm = isOnMessages
    ? 0
    : parseFromSelectors([
        'a[href="/messages"]',
        '[data-testid="bottomBarMessagesBtn"]',
      ]);

  return { notifications, dm };
})();
`;

export const GENERIC_READ_UNREAD_COUNTS_SCRIPT = `
(() => {
  const pathname = window.location.pathname || '';
  const isOnNotifications =
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/accounts/activity') ||
    pathname.startsWith('/my/notifications');
  const isOnMessages =
    pathname.startsWith('/messages') ||
    pathname.startsWith('/direct/inbox') ||
    pathname.startsWith('/inbox') ||
    pathname.startsWith('/conversations');

  const parseBadgeCount = (selectors) => {
    for (const selector of selectors) {
      const nodes = document.querySelectorAll(selector);
      for (const el of nodes) {
        const ariaNodes = [el, ...el.querySelectorAll('[aria-label]')];
        for (const node of ariaNodes) {
          const label = node.getAttribute('aria-label') || '';
          const match = label.match(/(\\d+)\\s*\\+?\\s*(?:件|unread|new|message)/i);
          if (match) {
            return Number.parseInt(match[1], 10) || 0;
          }
        }
        const badgeCandidates = el.querySelectorAll('span, div');
        for (const badge of badgeCandidates) {
          const text = (badge.textContent || '').trim();
          if (/^\\d+\\+?$/.test(text)) {
            return Number.parseInt(text.replace('+', ''), 10) || 0;
          }
        }
      }
    }
    return 0;
  };

  let notifications = 0;
  if (!isOnNotifications) {
    notifications = parseBadgeCount([
      'a[href="/notifications"]',
      'a[href="/activity"]',
      'a[href*="/accounts/activity"]',
      'a[href="/my/notifications"]',
    ]);
    if (notifications === 0) {
      const titleMatch = document.title.match(/^\\((\\d+)\\+?\\)/);
      if (titleMatch) {
        notifications = Number.parseInt(titleMatch[1], 10) || 0;
      }
    }
  }

  const dm = isOnMessages
    ? 0
    : parseBadgeCount([
        'a[href*="/direct/inbox"]',
        'a[href*="chat.reddit.com"]',
        'a[href="/inbox"]',
        'a[href="/conversations"]',
        'a[href="/messages"]',
      ]);

  return { notifications, dm };
})();
`;

export function getReadUnreadCountsScript(service: ServiceKind): string {
  if (service === 'x') {
    return READ_UNREAD_COUNTS_SCRIPT;
  }
  if (service === 'bluesky') {
    return BLUESKY_READ_UNREAD_COUNTS_SCRIPT;
  }
  return GENERIC_READ_UNREAD_COUNTS_SCRIPT;
}

export const READ_NOTIFICATION_ITEMS_SCRIPT = `
(() => {
  const pathname = window.location.pathname || '';
  const isNotificationPage =
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/my/notifications');
  if (!isNotificationPage) {
    return null;
  }

  const classify = (text, isTweetArticle) => {
    const lower = text.toLowerCase();
    if (
      text.includes('いいね') ||
      lower.includes('liked your') ||
      lower.includes('liked a post') ||
      lower.includes('favorited')
    ) {
      return 'like';
    }
    if (
      text.includes('リポスト') ||
      text.includes('リツイート') ||
      text.includes('ブースト') ||
      text.includes('リノート') ||
      lower.includes('reposted') ||
      lower.includes('retweeted') ||
      lower.includes('boosted') ||
      lower.includes('renoted')
    ) {
      return 'repost';
    }
    if (
      text.includes('フォローされました') ||
      text.includes('フォローしました') ||
      lower.includes('followed you')
    ) {
      return 'follow';
    }
    if (
      isTweetArticle ||
      text.includes('返信') ||
      text.includes('引用') ||
      text.includes('メンション') ||
      lower.includes('replied') ||
      lower.includes('quoted') ||
      lower.includes('mentioned')
    ) {
      return 'reply';
    }
    return 'other';
  };

  const extractStableId = (node, category) => {
    const permalinkAnchor = node.querySelector(
      'a[href*="/status/"], a[href*="/post/"], a[href*="/notes/"]'
    );
    const permalink = permalinkAnchor ? permalinkAnchor.getAttribute('href') || '' : '';

    const clone = node.cloneNode(true);
    if (clone && typeof clone.querySelectorAll === 'function') {
      const timeNodes = clone.querySelectorAll('time');
      for (const t of timeNodes) {
        t.remove();
      }
      const statNodes = clone.querySelectorAll(
        '[data-testid="reply"], [data-testid="retweet"], [data-testid="like"], [data-testid="bookmark"], [role="group"]'
      );
      for (const s of statNodes) {
        s.remove();
      }
    }
    const cleaned = ((clone && clone.textContent) || '')
      .replace(/\\s+/g, ' ')
      .replace(/たった今|just now/gi, '')
      .replace(/\\b\\d+\\s*(?:秒|分|時間|日|週間|か月|ヶ月|年)(?:前)?/g, '')
      .replace(/\\b\\d+\\s*[smhdw]\\b/gi, '')
      .replace(/[·•・]+/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();

    if (permalink) {
      return category + ':' + permalink + ':' + cleaned.slice(0, 48);
    }
    return category + ':' + cleaned.slice(0, 84);
  };

  const nodes = document.querySelectorAll(
    'article[data-testid="notification"], article[data-testid="tweet"], [data-testid^="feedItem-"], article.notification'
  );
  const items = [];
  const seen = new Set();

  for (const node of nodes) {
    if (items.length >= 8) {
      break;
    }
    const rawText = (node.textContent || '').replace(/\\s+/g, ' ').trim();
    if (!rawText) {
      continue;
    }
    const isTweetArticle = node.getAttribute('data-testid') === 'tweet';
    const category = classify(rawText, isTweetArticle);
    const id = extractStableId(node, category);
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    items.push({
      id,
      category,
      summary: rawText.slice(0, 90),
    });
  }

  return {
    items,
    scrolledDown: (window.scrollY || document.documentElement.scrollTop || 0) > 120,
  };
})();
`;

