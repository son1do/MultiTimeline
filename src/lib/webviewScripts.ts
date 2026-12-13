export const COMPACT_MODE_CSS = `
  /* Hide right trend/recommendation sidebar */
  [data-testid="sidebarColumn"] {
    display: none !important;
  }

  /* Collapse left navigation rail to maximize timeline width */
  header[role="banner"] {
    width: 0 !important;
    min-width: 0 !important;
    max-width: 0 !important;
    overflow: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
  }

  /* Expand main primary column across available viewport */
  main[role="main"] {
    align-items: stretch !important;
    flex-grow: 1 !important;
    width: 100% !important;
  }

  main[role="main"] > div {
    width: 100% !important;
    max-width: 100% !important;
  }

  [data-testid="primaryColumn"] {
    width: 100% !important;
    max-width: 100% !important;
    margin: 0 !important;
    border-left: none !important;
    border-right: none !important;
  }

  /* Hide floating Grok / message drawers that crowd narrow columns */
  [data-testid="GrokDrawer"],
  [data-testid="DMDrawer"] {
    display: none !important;
  }
`;

export const READ_ONLY_LOCK_CSS = `
  /* Hide inline post/reply composer boxes completely in read-only mode */
  [data-testid="primaryColumn"] div:has([data-testid="tweetButtonInline"]):not(:has([data-testid="cellInnerDiv"])):not(:has(article)):not(:has(section)),
  [data-testid="cellInnerDiv"]:has([data-testid="tweetButtonInline"]):not(:has(article)),
  [data-testid="SideNav_NewTweet_Button"],
  a[href="/compose/post"],
  a[href="/compose/tweet"] {
    display: none !important;
  }

  /* Disable engagement, compose, and follow actions to prevent accidental interactions */
  [data-testid="like"],
  [data-testid="unlike"],
  [data-testid="retweet"],
  [data-testid="unretweet"],
  [data-testid="reply"],
  [data-testid="bookmark"],
  [data-testid="removeBookmark"],
  [data-testid="tweetButton"],
  [data-testid="tweetButtonInline"],
  [data-testid="tweetTextarea_0"],
  [data-testid="tweetTextarea_0RichTextInputContainer"],
  [data-testid$="-follow"],
  [data-testid$="-unfollow"] {
    pointer-events: none !important;
    opacity: 0.3 !important;
    filter: grayscale(1) !important;
    cursor: not-allowed !important;
  }
`;

export const SCROLL_TO_TOP_SCRIPT = `
  window.scrollTo({ top: 0, behavior: 'smooth' });
`;

export const READ_UNREAD_COUNTS_SCRIPT = `
(() => {
  const parseCountFromLink = (selector) => {
    const link = document.querySelector(selector);
    if (!link) return 0;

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
    return 0;
  };

  const pathname = window.location.pathname || '';
  const isOnNotifications = pathname.startsWith('/notifications');
  const isOnMessages = pathname.startsWith('/messages');

  let notifications = isOnNotifications
    ? 0
    : parseCountFromLink('a[data-testid="AppTabBar_Notifications_Link"]');
  const dm = isOnMessages
    ? 0
    : parseCountFromLink('a[data-testid="AppTabBar_DirectMessage_Link"]');

  if (!isOnNotifications && notifications === 0) {
    const titleMatch = document.title.match(/^\\((\\d+)\\+?\\)/);
    if (titleMatch) {
      const titleCount = Number.parseInt(titleMatch[1], 10) || 0;
      notifications = Math.max(0, titleCount - dm);
    }
  }

  return { notifications, dm };
})();
`;

export const CAN_SAFE_AUTO_REFRESH_SCRIPT = `
(() => {
  if (window.scrollY > 48) {
    return false;
  }

  const active = document.activeElement;
  if (active && active !== document.body && active !== document.documentElement) {
    const tag = active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return false;
    }
    if (active.getAttribute('contenteditable') === 'true' || active.closest('[contenteditable="true"]')) {
      return false;
    }
  }

  if (document.querySelector('[role="dialog"]')) {
    return false;
  }

  return true;
})();
`;

export function buildReadOnlyKeyGuardScript(enabled: boolean): string {
  return `
(() => {
  window.__mtReadOnlyGuard = ${enabled ? 'true' : 'false'};
  if (window.__mtReadOnlyGuardInstalled) {
    return;
  }
  window.__mtReadOnlyGuardInstalled = true;
  const blockedSingleKeys = new Set(['n', 'l', 't', 'r', 'b', 'm']);
  window.addEventListener(
    'keydown',
    (event) => {
      if (!window.__mtReadOnlyGuard) {
        return;
      }
      const target = event.target;
      const isEditable =
        target &&
        typeof target === 'object' &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          (typeof target.closest === 'function' && Boolean(target.closest('[contenteditable="true"]'))));

      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }

      if (isEditable || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (blockedSingleKeys.has(event.key.toLowerCase())) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
})();
`;
}

export function buildCleanFilterScript(enabled: boolean, keywords: string[]): string {
  const normalizedKeywords = keywords
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 0);
  const sig = `${enabled ? '1' : '0'}:${normalizedKeywords.join('|')}`;

  return `
(() => {
  window.__mtCleanFilterConfig = {
    enabled: ${enabled ? 'true' : 'false'},
    keywords: ${JSON.stringify(normalizedKeywords)},
    sig: ${JSON.stringify(sig)},
  };

  const applyFilter = () => {
    const cfg = window.__mtCleanFilterConfig;
    const cells = document.querySelectorAll('[data-testid="cellInnerDiv"]');
    for (const cell of cells) {
      if (cell.getAttribute('data-mt-filter-sig') === cfg.sig) {
        continue;
      }

      if (!cfg.enabled) {
        if (cell.getAttribute('data-mt-hidden') === '1') {
          cell.style.display = '';
          cell.removeAttribute('data-mt-hidden');
        }
        cell.setAttribute('data-mt-filter-sig', cfg.sig);
        continue;
      }

      let shouldHide = Boolean(cell.querySelector('[data-testid="placementTracking"]'));

      if (!shouldHide) {
        const spans = cell.querySelectorAll('span');
        for (const span of spans) {
          const text = (span.textContent || '').trim();
          if (text === 'プロモーション' || text === 'Promoted' || text === 'Ad') {
            shouldHide = true;
            break;
          }
        }
      }

      if (!shouldHide && cfg.keywords.length > 0) {
        const tweetTextEl = cell.querySelector('[data-testid="tweetText"]');
        if (tweetTextEl) {
          const lower = (tweetTextEl.textContent || '').toLowerCase();
          for (const kw of cfg.keywords) {
            if (lower.includes(kw)) {
              shouldHide = true;
              break;
            }
          }
        }
      }

      if (shouldHide) {
        cell.style.display = 'none';
        cell.setAttribute('data-mt-hidden', '1');
      } else if (cell.getAttribute('data-mt-hidden') === '1') {
        cell.style.display = '';
        cell.removeAttribute('data-mt-hidden');
      }
      cell.setAttribute('data-mt-filter-sig', cfg.sig);
    }
  };

  if (!window.__mtCleanFilterObserver) {
    let timer = null;
    const scheduleApply = () => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        applyFilter();
      }, 200);
    };
    const observer = new MutationObserver(scheduleApply);
    observer.observe(document.body, { childList: true, subtree: true });
    window.__mtCleanFilterObserver = observer;
  }

  applyFilter();
})();
`;
}
