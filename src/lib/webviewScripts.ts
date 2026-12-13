import type { ResolvedTheme, ServiceKind } from '../../shared/types';

const SURFACE_PALETTES: Record<
  ResolvedTheme,
  {
    isDark: boolean;
    bg: string;
    bgGlass: string;
    surface: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    scrollTrack: string;
    scrollThumb: string;
  }
> = {
  dark: {
    isDark: true,
    bg: '#101215',
    bgGlass: 'rgba(16, 18, 21, 0.92)',
    surface: '#171a1f',
    border: '#22262e',
    textPrimary: '#eceef2',
    textSecondary: '#8b949e',
    scrollTrack: '#101215',
    scrollThumb: '#2c313b',
  },
  slate: {
    isDark: true,
    bg: '#111720',
    bgGlass: 'rgba(17, 23, 32, 0.92)',
    surface: '#192230',
    border: '#232f40',
    textPrimary: '#e8eef7',
    textSecondary: '#8ea0b8',
    scrollTrack: '#111720',
    scrollThumb: '#2d3b50',
  },
  light: {
    isDark: false,
    bg: '#ffffff',
    bgGlass: 'rgba(255, 255, 255, 0.94)',
    surface: '#f3f3ef',
    border: '#e2e2dc',
    textPrimary: '#0f1419',
    textSecondary: '#536471',
    scrollTrack: '#f6f6f3',
    scrollThumb: '#c8c8c0',
  },
  paper: {
    isDark: false,
    bg: '#faf7f0',
    bgGlass: 'rgba(250, 247, 240, 0.94)',
    surface: '#efe9dc',
    border: '#ddd6c8',
    textPrimary: '#1f1c17',
    textSecondary: '#665e52',
    scrollTrack: '#f3efe6',
    scrollThumb: '#cbc3b4',
  },
};

export function getUnifiedSurfaceCss(
  service: ServiceKind,
  resolvedTheme: ResolvedTheme
): string {
  const { isDark, bg, bgGlass, border, scrollTrack, scrollThumb } =
    SURFACE_PALETTES[resolvedTheme];

  const baseCss = `
    html,
    body {
      background-color: ${bg} !important;
    }

    ::-webkit-scrollbar {
      width: 8px !important;
      height: 8px !important;
    }

    ::-webkit-scrollbar-track {
      background: ${scrollTrack} !important;
    }

    ::-webkit-scrollbar-thumb {
      background: ${scrollThumb} !important;
      border-radius: 4px !important;
    }
  `;

  if (service === 'x') {
    const overrides = isDark
      ? `
        html,
        body,
        #react-root,
        #react-root > div,
        main[role="main"],
        [data-testid="primaryColumn"],
        [data-testid="primaryColumn"] > div,
        [style*="background-color: rgb(0, 0, 0)"],
        [style*="background-color: rgb(21, 32, 43)"] {
          background-color: ${bg} !important;
        }

        [style*="background-color: rgba(0, 0, 0"],
        [style*="background-color: rgba(21, 32, 43"] {
          background-color: ${bgGlass} !important;
        }

        [data-testid="primaryColumn"],
        [data-testid="cellInnerDiv"] > div > div {
          border-color: ${border} !important;
        }
      `
      : `
        html,
        body,
        #react-root,
        #react-root > div,
        main[role="main"],
        [data-testid="primaryColumn"],
        [data-testid="primaryColumn"] > div,
        [style*="background-color: rgb(255, 255, 255)"] {
          background-color: ${bg} !important;
        }

        [style*="background-color: rgba(255, 255, 255"] {
          background-color: ${bgGlass} !important;
        }

        [data-testid="primaryColumn"],
        [data-testid="cellInnerDiv"] > div > div {
          border-color: ${border} !important;
        }
      `;
    return `${baseCss}\n${overrides}`;
  }

  if (service === 'bluesky') {
    const overrides = isDark
      ? `
        html,
        body,
        #root,
        #root > div,
        main[role="main"],
        [style*="background-color: rgb(0, 0, 0)"],
        [style*="background-color: rgb(22, 30, 39)"],
        [style*="background-color: rgb(21, 24, 28)"],
        [style*="background-color: rgb(20, 23, 26)"] {
          background-color: ${bg} !important;
        }

        [style*="background-color: rgba(0, 0, 0"],
        [style*="background-color: rgba(22, 30, 39"] {
          background-color: ${bgGlass} !important;
        }

        [style*="border-color: rgb(46, 64, 82)"],
        [style*="border-color: rgb(47, 51, 54)"],
        [style*="border-bottom-color: rgb(46, 64, 82)"],
        [style*="border-bottom-color: rgb(47, 51, 54)"] {
          border-color: ${border} !important;
        }
      `
      : `
        html,
        body,
        #root,
        #root > div,
        main[role="main"],
        [style*="background-color: rgb(255, 255, 255)"] {
          background-color: ${bg} !important;
        }

        [style*="background-color: rgba(255, 255, 255"] {
          background-color: ${bgGlass} !important;
        }

        [style*="border-color: rgb(212, 219, 226)"],
        [style*="border-bottom-color: rgb(212, 219, 226)"] {
          border-color: ${border} !important;
        }
      `;
    return `${baseCss}\n${overrides}`;
  }

  return baseCss;
}

export function getForcedSurfaceCss(
  service: ServiceKind,
  resolvedTheme: ResolvedTheme
): string {
  const {
    isDark,
    bg,
    bgGlass,
    surface,
    border,
    textPrimary,
    textSecondary,
    scrollTrack,
    scrollThumb,
  } = SURFACE_PALETTES[resolvedTheme];

  if (service !== 'x') {
    return getUnifiedSurfaceCss(service, resolvedTheme);
  }

  const base = `
    html,
    body {
      color-scheme: ${isDark ? 'dark' : 'light'} !important;
      background-color: ${bg} !important;
      color: ${textPrimary} !important;
    }

    ::-webkit-scrollbar {
      width: 8px !important;
      height: 8px !important;
    }

    ::-webkit-scrollbar-track {
      background: ${scrollTrack} !important;
    }

    ::-webkit-scrollbar-thumb {
      background: ${scrollThumb} !important;
      border-radius: 4px !important;
    }
  `;

  if (!isDark) {
    return `${base}
      /* Force-convert dark X surfaces to light / paper theme */
      #react-root,
      #react-root > div,
      main[role="main"],
      [data-testid="primaryColumn"],
      [data-testid="primaryColumn"] > div,
      [data-testid="primaryColumn"] > div > div,
      [data-testid="primaryColumn"] section,
      [data-testid="primaryColumn"] article,
      [data-testid="primaryColumn"] [data-testid="cellInnerDiv"],
      [data-testid="primaryColumn"] [data-testid="cellInnerDiv"] > div,
      [data-testid="primaryColumn"] [role="tablist"],
      [data-testid="primaryColumn"] [role="tablist"] > div,
      [data-testid="primaryColumn"] .r-kemksi,
      [style*="background-color: rgb(0, 0, 0)"],
      [style*="background-color: rgb(21, 32, 43)"] {
        background-color: ${bg} !important;
      }

      [data-testid="primaryColumn"] [style*="background-color: rgba(0, 0, 0"],
      [data-testid="primaryColumn"] [style*="background-color: rgba(21, 32, 43"],
      [data-testid="primaryColumn"] > div > div:first-child {
        background-color: ${bgGlass} !important;
      }

      [data-testid="SearchBox_Search_Input_label"],
      form[role="search"] > div,
      [style*="background-color: rgb(22, 24, 28)"],
      [style*="background-color: rgb(32, 35, 39)"],
      [style*="background-color: rgb(39, 51, 64)"],
      [style*="background-color: rgb(25, 39, 52)"] {
        background-color: ${surface} !important;
      }

      /* Primary & secondary text legibility */
      [data-testid="primaryColumn"] [data-testid="tweetText"],
      [data-testid="primaryColumn"] [data-testid="tweetText"] span,
      [data-testid="primaryColumn"] [data-testid="User-Name"] > div:first-child span,
      [data-testid="primaryColumn"] [role="tab"],
      [data-testid="primaryColumn"] [role="tab"] span,
      [data-testid="primaryColumn"] h1,
      [data-testid="primaryColumn"] h2,
      [data-testid="primaryColumn"] h3,
      [data-testid="primaryColumn"] input,
      [data-testid="primaryColumn"] textarea,
      [data-testid="primaryColumn"] [contenteditable="true"],
      [data-testid="primaryColumn"] .r-1nao33i,
      [data-testid="primaryColumn"] .r-vlxjld,
      [style*="color: rgb(231, 233, 234)"],
      [style*="color: rgb(247, 249, 249)"] {
        color: ${textPrimary} !important;
      }

      [style*="color: rgb(113, 118, 123)"],
      [style*="color: rgb(139, 152, 165)"] {
        color: ${textSecondary} !important;
      }

      [data-testid="primaryColumn"] a[href] span[style*="color: rgb(29, 155, 240)"],
      [data-testid="primaryColumn"] a[style*="color: rgb(29, 155, 240)"] {
        color: #1d9bf0 !important;
      }

      [data-testid="primaryColumn"] svg {
        color: ${textSecondary};
      }

      [data-testid="primaryColumn"] [data-testid="app-bar-back"] svg,
      [data-testid="primaryColumn"] [aria-label="戻る"] svg,
      [data-testid="primaryColumn"] [aria-label="Back"] svg {
        color: ${textPrimary} !important;
      }

      /* Keep primary compose buttons legible */
      [data-testid="tweetButtonInline"],
      [data-testid="tweetButton"] {
        background-color: #0f1419 !important;
        color: #ffffff !important;
      }

      [data-testid="tweetButtonInline"] span,
      [data-testid="tweetButton"] span {
        color: #ffffff !important;
      }

      /* Borders */
      [data-testid="primaryColumn"],
      [data-testid="cellInnerDiv"] > div > div,
      [style*="border-color: rgb(47, 51, 54)"],
      [style*="border-color: rgb(56, 68, 77)"],
      [style*="border-bottom-color: rgb(47, 51, 54)"],
      [style*="border-bottom-color: rgb(56, 68, 77)"] {
        border-color: ${border} !important;
      }
    `;
  }

  return `${base}
    /* Force-convert light X surfaces to dark / slate theme */
    #react-root,
    #react-root > div,
    main[role="main"],
    [data-testid="primaryColumn"],
    [data-testid="primaryColumn"] > div,
    [data-testid="primaryColumn"] > div > div,
    [data-testid="primaryColumn"] section,
    [data-testid="primaryColumn"] article,
    [data-testid="primaryColumn"] [data-testid="cellInnerDiv"],
    [data-testid="primaryColumn"] [data-testid="cellInnerDiv"] > div,
    [data-testid="primaryColumn"] [role="tablist"],
    [data-testid="primaryColumn"] [role="tablist"] > div,
    [data-testid="primaryColumn"] .r-14lw9ot,
    [style*="background-color: rgb(255, 255, 255)"] {
      background-color: ${bg} !important;
    }

    [data-testid="primaryColumn"] [style*="background-color: rgba(255, 255, 255"],
    [data-testid="primaryColumn"] > div > div:first-child {
      background-color: ${bgGlass} !important;
    }

    [data-testid="SearchBox_Search_Input_label"],
    form[role="search"] > div,
    [style*="background-color: rgb(239, 243, 244)"],
    [style*="background-color: rgb(247, 249, 249)"] {
      background-color: ${surface} !important;
    }

    [data-testid="primaryColumn"] [data-testid="tweetText"],
    [data-testid="primaryColumn"] [data-testid="tweetText"] span,
    [data-testid="primaryColumn"] [data-testid="User-Name"] > div:first-child span,
    [data-testid="primaryColumn"] [role="tab"],
    [data-testid="primaryColumn"] [role="tab"] span,
    [data-testid="primaryColumn"] h1,
    [data-testid="primaryColumn"] h2,
    [data-testid="primaryColumn"] h3,
    [data-testid="primaryColumn"] input,
    [data-testid="primaryColumn"] textarea,
    [data-testid="primaryColumn"] [contenteditable="true"],
    [data-testid="primaryColumn"] .r-18jsvk2,
    [style*="color: rgb(15, 20, 25)"] {
      color: ${textPrimary} !important;
    }

    [style*="color: rgb(83, 100, 113)"] {
      color: ${textSecondary} !important;
    }

    [data-testid="primaryColumn"],
    [data-testid="cellInnerDiv"] > div > div,
    [style*="border-color: rgb(239, 243, 244)"],
    [style*="border-bottom-color: rgb(239, 243, 244)"] {
      border-color: ${border} !important;
    }
  `;
}

export function buildDetectPagePolarityScript(service: ServiceKind): string {
  const serviceLiteral = JSON.stringify(service);
  return `
    (() => {
      try {
        const service = ${serviceLiteral};
        const parseRgbLuminance = (value) => {
          if (!value || typeof value !== 'string') return null;
          const m = value.match(/rgba?\\((\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([\\d.]+))?\\)/i);
          if (!m) return null;
          const alpha = m[4] !== undefined ? Number(m[4]) : 1;
          if (!Number.isFinite(alpha) || alpha < 0.2) return null;
          const r = Number(m[1]);
          const g = Number(m[2]);
          const b = Number(m[3]);
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };

        const docEl = document.documentElement;
        const body = document.body;

        if (service === 'x' && body) {
          const inlineBgLum = parseRgbLuminance(body.style && body.style.backgroundColor);
          if (inlineBgLum !== null) {
            return inlineBgLum < 128 ? 'dark' : 'light';
          }
        }

        if (service === 'bluesky' && docEl) {
          if (docEl.classList.contains('theme--dark') || docEl.classList.contains('theme--dim')) {
            return 'dark';
          }
          if (docEl.classList.contains('theme--light')) {
            return 'light';
          }
        }

        const scheme = (docEl && docEl.style && docEl.style.colorScheme) || '';
        if (/dark/i.test(scheme) && !/light/i.test(scheme)) {
          return 'dark';
        }
        if (/light/i.test(scheme) && !/dark/i.test(scheme)) {
          return 'light';
        }

        const sampleSelectors =
          service === 'x'
            ? ['[data-testid="tweetText"]', 'article span', 'main h2', 'body']
            : service === 'bluesky'
              ? ['main [data-testid="postText"]', 'main span', 'body']
              : ['main p', 'article', 'main', 'body'];

        for (const sel of sampleSelectors) {
          const el = document.querySelector(sel);
          if (!el) continue;
          const textLum = parseRgbLuminance(window.getComputedStyle(el).color);
          if (textLum === null) continue;
          if (textLum >= 165) return 'dark';
          if (textLum <= 95) return 'light';
        }

        return 'unknown';
      } catch {
        return 'unknown';
      }
    })();
  `;
}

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

export const BLUESKY_COMPACT_MODE_CSS = `
  /* Collapse Bluesky left navigation and right sidebar to maximize timeline width */
  nav[role="navigation"],
  [data-testid="leftNav"],
  [data-testid="rightSidebar"],
  aside {
    display: none !important;
  }

  main[role="main"] {
    width: 100% !important;
    max-width: 100% !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
  }
`;

export const THREADS_COMPACT_MODE_CSS = `
  /* Collapse Threads left vertical navigation rail in narrow columns */
  nav[role="navigation"] {
    display: none !important;
  }

  main[role="main"] {
    width: 100% !important;
    max-width: 100% !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
  }
`;

export const MASTODON_COMPACT_MODE_CSS = `
  /* Hide Mastodon left compose drawer and right navigation sidebar */
  .columns-area__panels__pane--compositional,
  .columns-area__panels__pane--nav,
  .drawer,
  .navigation-panel {
    display: none !important;
  }

  .columns-area__panels__main,
  .column {
    width: 100% !important;
    max-width: 100% !important;
    flex: 1 1 100% !important;
  }
`;

export const MISSKEY_COMPACT_MODE_CSS = `
  /* Hide Misskey secondary sidebars/widgets in narrow columns */
  aside,
  [class*="widgets"],
  [class*="nav"] {
    max-width: 100%;
  }

  main {
    width: 100% !important;
    max-width: 100% !important;
  }
`;

export function getCompactModeCss(service: ServiceKind): string {
  switch (service) {
    case 'bluesky':
      return BLUESKY_COMPACT_MODE_CSS;
    case 'threads':
      return THREADS_COMPACT_MODE_CSS;
    case 'mastodon':
      return MASTODON_COMPACT_MODE_CSS;
    case 'misskey':
      return MISSKEY_COMPACT_MODE_CSS;
    default:
      return COMPACT_MODE_CSS;
  }
}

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

export const BLUESKY_READ_ONLY_LOCK_CSS = `
  /* Hide compose triggers in Bluesky read-only mode */
  [data-testid="composeFAB"],
  [data-testid="leftNavComposeBtn"],
  [data-testid="profileHeaderComposeBtn"],
  button[aria-label="New post"],
  button[aria-label="新しい投稿"] {
    display: none !important;
  }

  /* Disable engagement, compose publish, and follow actions */
  [data-testid="likeBtn"],
  [data-testid="repostBtn"],
  [data-testid="replyBtn"],
  [data-testid="followBtn"],
  [data-testid="unfollowBtn"],
  [data-testid="composerPublishBtn"],
  [data-testid="postDropdownBtn"] {
    pointer-events: none !important;
    opacity: 0.3 !important;
    filter: grayscale(1) !important;
    cursor: not-allowed !important;
  }
`;

export const THREADS_READ_ONLY_LOCK_CSS = `
  div[role="button"][aria-label*="Create"],
  div[role="button"][aria-label*="作成"],
  div[role="button"][aria-label*="Like"],
  div[role="button"][aria-label*="いいね"],
  div[role="button"][aria-label*="Reply"],
  div[role="button"][aria-label*="返信"],
  div[role="button"][aria-label*="Repost"],
  div[role="button"][aria-label*="再投稿"] {
    pointer-events: none !important;
    opacity: 0.3 !important;
    filter: grayscale(1) !important;
    cursor: not-allowed !important;
  }
`;

export const MASTODON_READ_ONLY_LOCK_CSS = `
  .compose-form,
  .floating-action-button {
    display: none !important;
  }

  .status__action-bar button,
  .detailed-status__action-bar button,
  .account__header__tabs__buttons button {
    pointer-events: none !important;
    opacity: 0.3 !important;
    filter: grayscale(1) !important;
    cursor: not-allowed !important;
  }
`;

export const MISSKEY_READ_ONLY_LOCK_CSS = `
  button[aria-label*="ノート"],
  button[aria-label*="Note"],
  button[aria-label*="リアクション"],
  button[aria-label*="Reaction"],
  button[aria-label*="リノート"],
  button[aria-label*="Renote"],
  button[aria-label*="返信"],
  button[aria-label*="Reply"] {
    pointer-events: none !important;
    opacity: 0.3 !important;
    filter: grayscale(1) !important;
    cursor: not-allowed !important;
  }
`;

export function getReadOnlyLockCss(service: ServiceKind): string {
  switch (service) {
    case 'bluesky':
      return BLUESKY_READ_ONLY_LOCK_CSS;
    case 'threads':
      return THREADS_READ_ONLY_LOCK_CSS;
    case 'mastodon':
      return MASTODON_READ_ONLY_LOCK_CSS;
    case 'misskey':
      return MISSKEY_READ_ONLY_LOCK_CSS;
    default:
      return READ_ONLY_LOCK_CSS;
  }
}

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

  let notifications = isOnNotifications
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

export const GENERIC_READ_UNREAD_COUNTS_SCRIPT = `
(() => {
  const pathname = window.location.pathname || '';
  const isOnNotifications =
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/my/notifications');
  const isOnMessages =
    pathname.startsWith('/messages') ||
    pathname.startsWith('/conversations');

  let notifications = 0;
  if (!isOnNotifications) {
    const titleMatch = document.title.match(/^\\((\\d+)\\+?\\)/);
    if (titleMatch) {
      notifications = Number.parseInt(titleMatch[1], 10) || 0;
    }
  }
  return { notifications, dm: isOnMessages ? 0 : 0 };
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
    const id = rawText.slice(0, 84);
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    const isTweetArticle = node.getAttribute('data-testid') === 'tweet';
    items.push({
      id,
      category: classify(rawText, isTweetArticle),
      summary: rawText.slice(0, 90),
    });
  }

  return items;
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

export function buildReadOnlyKeyGuardScript(
  enabled: boolean,
  service: ServiceKind = 'x'
): string {
  const blockedKeys =
    service === 'bluesky'
      ? ['n', 'l', 'r']
      : ['n', 'l', 't', 'r', 'b', 'm'];

  return `
(() => {
  window.__mtReadOnlyGuard = ${enabled ? 'true' : 'false'};
  window.__mtReadOnlyBlockedKeys = new Set(${JSON.stringify(blockedKeys)});
  if (window.__mtReadOnlyGuardInstalled) {
    return;
  }
  window.__mtReadOnlyGuardInstalled = true;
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

      if (window.__mtReadOnlyBlockedKeys && window.__mtReadOnlyBlockedKeys.has(event.key.toLowerCase())) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
})();
`;
}

export function buildCleanFilterScript(
  enabled: boolean,
  keywords: string[],
  service: ServiceKind = 'x'
): string {
  const normalizedKeywords = keywords
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 0);
  const sig = `${service}:${enabled ? '1' : '0'}:${normalizedKeywords.join('|')}`;
  const cellSelector =
    service === 'x'
      ? '[data-testid="cellInnerDiv"]'
      : service === 'bluesky'
        ? '[data-testid^="feedItem-"], [data-testid^="postThreadItem-"]'
        : service === 'mastodon'
          ? 'article, .status__wrapper'
          : 'article';
  const textSelector =
    service === 'x'
      ? '[data-testid="tweetText"]'
      : service === 'bluesky'
        ? '[data-testid="postText"]'
        : service === 'mastodon'
          ? '.status__content'
          : 'article';

  return `
(() => {
  window.__mtCleanFilterConfig = {
    enabled: ${enabled ? 'true' : 'false'},
    keywords: ${JSON.stringify(normalizedKeywords)},
    sig: ${JSON.stringify(sig)},
    isX: ${service === 'x' ? 'true' : 'false'},
    cellSelector: ${JSON.stringify(cellSelector)},
    textSelector: ${JSON.stringify(textSelector)},
  };

  const applyFilter = () => {
    const cfg = window.__mtCleanFilterConfig;
    const cells = document.querySelectorAll(cfg.cellSelector);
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

      let shouldHide = false;

      if (cfg.isX) {
        shouldHide = Boolean(cell.querySelector('[data-testid="placementTracking"]'));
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
      }

      if (!shouldHide && cfg.keywords.length > 0) {
        const textEl = cell.querySelector(cfg.textSelector) || cell;
        const lower = (textEl.textContent || '').toLowerCase();
        for (const kw of cfg.keywords) {
          if (lower.includes(kw)) {
            shouldHide = true;
            break;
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
