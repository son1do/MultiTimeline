import type { ServiceKind } from '../../../shared/types';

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

  const path = (location.pathname || '').toLowerCase();
  const title = (document.title || '').toLowerCase();
  if (
    path.includes('/cdn-cgi/') ||
    path.includes('/account/access') ||
    title.includes('just a moment') ||
    title.includes('attention required') ||
    title.includes('しばらくお待ちください') ||
    title.includes('セキュリティ検証') ||
    document.querySelector(
      '#challenge-running, #challenge-form, .cf-browser-verification, iframe[src*="challenges.cloudflare.com"], iframe[title*="Cloudflare"]'
    )
  ) {
    return false;
  }

  return true;
})();
`;

export const TRY_X_SOFT_REFRESH_SCRIPT = `
(() => {
  const newPostsPattern =
    /^(?:show\\s+\\d+\\s+posts?|show\\s+new\\s+posts?|\\d+\\s*件の(?:新しい)?ポストを表示|新しいポストを表示|新着ポストを表示)$/i;

  const pill = document.querySelector('[data-testid="pillLabel"]');
  if (pill) {
    const pillButton = pill.closest('button, [role="button"]');
    if (pillButton instanceof HTMLElement) {
      pillButton.click();
      return 'soft-clicked';
    }
  }

  const primary = document.querySelector('[data-testid="primaryColumn"]') || document;
  const candidates = primary.querySelectorAll('button, [role="button"]');
  for (const el of candidates) {
    if (!(el instanceof HTMLElement)) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0 || rect.top < 0 || rect.top > 560) {
      continue;
    }
    const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
    if (text && newPostsPattern.test(text)) {
      el.click();
      return 'soft-clicked';
    }
  }

  if ((location.pathname || '').startsWith('/home')) {
    const activeTab = primary.querySelector('[role="tablist"] [role="tab"][aria-selected="true"]');
    if (activeTab instanceof HTMLElement) {
      const hasPopup = activeTab.getAttribute('aria-haspopup');
      const rect = activeTab.getBoundingClientRect();
      if (
        hasPopup !== 'menu' &&
        hasPopup !== 'listbox' &&
        rect.width > 0 &&
        rect.height > 0 &&
        rect.top >= 0 &&
        rect.top <= 240
      ) {
        activeTab.click();
        return 'tab-reclicked';
      }
    }
  }

  return 'noop';
})();
`;

export const TRY_X_BANNER_ONLY_REFRESH_SCRIPT = `
(() => {
  const newPostsPattern =
    /^(?:show\\s+\\d+\\s+posts?|show\\s+new\\s+posts?|\\d+\\s*件の(?:新しい)?ポストを表示|新しいポストを表示|新着ポストを表示)$/i;

  const pill = document.querySelector('[data-testid="pillLabel"]');
  if (pill) {
    const pillButton = pill.closest('button, [role="button"]');
    if (pillButton instanceof HTMLElement) {
      pillButton.click();
      return 'soft-clicked';
    }
  }

  const primary = document.querySelector('[data-testid="primaryColumn"]') || document;
  const candidates = primary.querySelectorAll('button, [role="button"]');
  for (const el of candidates) {
    if (!(el instanceof HTMLElement)) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0 || rect.top < 0 || rect.top > 560) {
      continue;
    }
    const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
    if (text && newPostsPattern.test(text)) {
      el.click();
      return 'soft-clicked';
    }
  }

  return 'noop';
})();
`;

export const TRY_BLUESKY_SOFT_REFRESH_SCRIPT = `
(() => {
  const loadBtn = document.querySelector('[data-testid="loadLatestBtn"]');
  if (loadBtn instanceof HTMLElement) {
    const rect = loadBtn.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      loadBtn.click();
      return 'soft-clicked';
    }
  }

  const pattern =
    /^(?:load\\s+new\\s+posts?|new\\s+posts?|新しい投稿(?:を読み込む)?|新着投稿)$/i;
  const buttons = document.querySelectorAll('button, [role="button"]');
  for (const el of buttons) {
    if (!(el instanceof HTMLElement)) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0 || rect.top < 0 || rect.top > 520) {
      continue;
    }
    const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
    if (text && pattern.test(text)) {
      el.click();
      return 'soft-clicked';
    }
  }

  if (location.pathname === '/' || location.pathname.startsWith('/home')) {
    const activeTab = document.querySelector('[role="tablist"] [role="tab"][aria-selected="true"]');
    if (activeTab instanceof HTMLElement) {
      const rect = activeTab.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.top <= 240) {
        activeTab.click();
        return 'tab-reclicked';
      }
    }
  }

  return 'noop';
})();
`;

export const TRY_FEDIVERSE_SOFT_REFRESH_SCRIPT = `
(() => {
  const pattern =
    /^(?:show\\s+\\d+\\s+new\\s+(?:posts?|items?|notes?)|show\\s+new\\s+(?:posts?|notes?)|load\\s+new(?:er)?|新しい(?:投稿|ノート)を表示|新着(?:の投稿|ノート)?(?:を表示)?|\\d+\\s*件の新着)$/i;
  const buttons = document.querySelectorAll('button, [role="button"], .load-more');
  for (const el of buttons) {
    if (!(el instanceof HTMLElement)) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0 || rect.top < 0 || rect.top > 480) {
      continue;
    }
    const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
    if (text && pattern.test(text)) {
      el.click();
      return 'soft-clicked';
    }
  }
  return 'noop';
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
  service: ServiceKind = 'x',
  alertKeywords: string[] = [],
  accentHex = '#60a5fa'
): string {
  const normalizedKeywords = keywords
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 0);
  const normalizedAlerts = alertKeywords
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
  const sig = `${service}:${enabled ? '1' : '0'}:${normalizedKeywords.join('|')}#${normalizedAlerts.map((k) => k.toLowerCase()).join('|')}:${accentHex}`;
  const cellSelector =
    service === 'x'
      ? '[data-testid="cellInnerDiv"]'
      : service === 'bluesky'
        ? '[data-testid^="feedItem-"], [data-testid^="postThreadItem-"]'
        : service === 'mastodon'
          ? 'article, .status__wrapper'
          : service === 'reddit'
            ? 'shreddit-post, shreddit-ad-post, article'
            : 'article';
  const textSelector =
    service === 'x'
      ? '[data-testid="tweetText"], [data-testid="User-Name"]'
      : service === 'bluesky'
        ? '[data-testid="postText"]'
        : service === 'mastodon'
          ? '.status__content'
          : 'article';
  const alertBodySelector =
    service === 'x'
      ? '[data-testid="tweetText"]'
      : service === 'bluesky'
        ? '[data-testid="postText"]'
        : service === 'mastodon'
          ? '.status__content'
          : service === 'misskey'
            ? '.text, [class*="text"]'
            : service === 'reddit'
              ? '[slot="text-body"], [data-testid="post-content"], h1, h2, h3, p'
              : '[data-testid="tweetText"], [data-testid="postText"], p';

  return `
(() => {
  window.__mtCleanFilterConfig = {
    enabled: ${enabled ? 'true' : 'false'},
    keywords: ${JSON.stringify(normalizedKeywords)},
    alerts: ${JSON.stringify(normalizedAlerts)},
    accentHex: ${JSON.stringify(accentHex)},
    sig: ${JSON.stringify(sig)},
    isX: ${service === 'x' ? 'true' : 'false'},
    isReddit: ${service === 'reddit' ? 'true' : 'false'},
    cellSelector: ${JSON.stringify(cellSelector)},
    textSelector: ${JSON.stringify(textSelector)},
    alertBodySelector: ${JSON.stringify(alertBodySelector)},
  };
  if (!(window.__mtAlertedPostKeys instanceof Set)) {
    window.__mtAlertedPostKeys = new Set();
  }

  const applyFilter = () => {
    const cfg = window.__mtCleanFilterConfig;
    const isInitialSeed = !window.__mtAlertSeeded;
    const cells = document.querySelectorAll(cfg.cellSelector);
    for (const cell of cells) {
      if (cell.getAttribute('data-mt-filter-sig') === cfg.sig) {
        continue;
      }

      let shouldHide = false;
      let combinedText = '';
      const readCombinedText = () => {
        if (combinedText) return combinedText;
        const textNodes = cell.querySelectorAll(cfg.textSelector);
        combinedText =
          textNodes.length > 0
            ? Array.from(textNodes)
                .map((n) => n.textContent || '')
                .join(' ')
            : cell.textContent || '';
        return combinedText;
      };

      if (cfg.enabled) {
        if (cfg.isX) {
          shouldHide = Boolean(cell.querySelector('[data-testid="placementTracking"]'));
          if (!shouldHide) {
            const spans = cell.querySelectorAll('span');
            for (const span of spans) {
              const text = (span.textContent || '').trim();
              if (
                text === '広告' ||
                text === 'プロモーション' ||
                text === 'Promoted' ||
                text === 'Ad'
              ) {
                shouldHide = true;
                break;
              }
            }
          }
        } else if (cfg.isReddit) {
          shouldHide =
            cell.tagName === 'SHREDDIT-AD-POST' ||
            Boolean(cell.querySelector('shreddit-ad-post'));
        }

        if (!shouldHide && cfg.keywords.length > 0) {
          const lower = readCombinedText().toLowerCase();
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

      if (!shouldHide && cfg.alerts.length > 0) {
        const bodyNodes = cell.querySelectorAll(cfg.alertBodySelector);
        const rawText = Array.from(bodyNodes)
          .map((n) => n.textContent || '')
          .join(' ')
          .replace(/\\s+/g, ' ')
          .trim();
        const lower = rawText.toLowerCase();
        let matchedAlert = '';
        if (lower.length > 0) {
          for (const alertKw of cfg.alerts) {
            if (lower.includes(alertKw.toLowerCase())) {
              matchedAlert = alertKw;
              break;
            }
          }
        }
        if (matchedAlert) {
          cell.style.boxShadow = 'inset 3px 0 0 ' + cfg.accentHex;
          cell.style.backgroundColor = 'color-mix(in srgb, ' + cfg.accentHex + ' 10%, transparent)';
          cell.setAttribute('data-mt-alert-hit', matchedAlert);
          const link = cell.querySelector('a[href*="/status/"], a[href*="/post/"]');
          const postKey =
            (link && link.getAttribute('href')) ||
            (matchedAlert.toLowerCase() + ':' + rawText.slice(0, 48));
          if (!window.__mtAlertedPostKeys.has(postKey)) {
            window.__mtAlertedPostKeys.add(postKey);
            if (!isInitialSeed) {
              console.debug(
                '__MT_KEYWORD_ALERT__:' +
                  JSON.stringify({
                    keyword: matchedAlert,
                    snippet: rawText.slice(0, 120),
                  })
              );
            }
          }
        } else if (cell.hasAttribute('data-mt-alert-hit')) {
          cell.style.boxShadow = '';
          cell.style.backgroundColor = '';
          cell.removeAttribute('data-mt-alert-hit');
        }
      } else if (cell.hasAttribute('data-mt-alert-hit')) {
        cell.style.boxShadow = '';
        cell.style.backgroundColor = '';
        cell.removeAttribute('data-mt-alert-hit');
      }

      cell.setAttribute('data-mt-filter-sig', cfg.sig);
    }
    window.__mtAlertSeeded = true;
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

export function buildMediaLightboxWatchScript(service: ServiceKind): string {
  const serviceLiteral = JSON.stringify(service);
  return `
(() => {
  const service = ${serviceLiteral};
  window.__mtMediaLightboxService = service;

  const hasLargeMedia = (root) => {
    if (!root) return false;
    const nodes = root.querySelectorAll('img, video');
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      if (rect.width >= 180 || rect.height >= 180) {
        return true;
      }
    }
    return false;
  };

  const detectLightboxOpen = () => {
    try {
      if (document.fullscreenElement) {
        return true;
      }
      const svc = window.__mtMediaLightboxService || 'x';
      const pathname = window.location.pathname || '';

      if (svc === 'x') {
        if (
          /\\/status\\/\\d+\\/(photo|video)\\/\\d+/i.test(pathname) ||
          /^\\/i\\/immersive/i.test(pathname)
        ) {
          return true;
        }
        const mediaModal = document.querySelector(
          '[aria-modal="true"] [data-testid="swipe-to-dismiss"], [role="dialog"] [data-testid="swipe-to-dismiss"], [aria-modal="true"] video, [role="dialog"] video'
        );
        if (mediaModal) {
          return true;
        }
        return false;
      }

      if (svc === 'bluesky') {
        const direct = document.querySelector(
          '[data-testid="imageLightbox"], [aria-label="Image viewer"], [aria-label="画像ビューア"]'
        );
        if (direct) {
          return true;
        }
        const dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"]');
        for (const dlg of dialogs) {
          if (dlg.querySelector('img[src*="feed_fullsize"], video')) {
            return true;
          }
        }
        return false;
      }

      // Threads / Mastodon / Misskey
      const explicit = document.querySelector(
        '.media-modal, .modal-root__modal--media, .mk-img-viewer, [class*="lightbox" i]'
      );
      if (explicit && hasLargeMedia(explicit)) {
        return true;
      }
      const dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"]');
      for (const dlg of dialogs) {
        if (hasLargeMedia(dlg)) {
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  };

  const findPostContainer = (node) => {
    if (!node || typeof node.closest !== 'function') {
      return null;
    }
    return node.closest(
      'article[data-testid="tweet"], [data-testid^="feedItem-"], [data-testid^="postThreadItem-"], article'
    );
  };

  const extractPostAnchorHref = (postEl) => {
    if (!postEl || typeof postEl.querySelector !== 'function') {
      return '';
    }
    const link = postEl.querySelector('a[href*="/status/"], a[href*="/post/"]');
    return link ? link.getAttribute('href') || '' : '';
  };

  const captureScrollAnchor = (triggerTarget) => {
    const scrollY =
      typeof window.scrollY === 'number'
        ? window.scrollY
        : (document.scrollingElement && document.scrollingElement.scrollTop) || 0;
    let postEl = findPostContainer(triggerTarget);
    if (!postEl) {
      const candidates = document.querySelectorAll(
        'article[data-testid="tweet"], [data-testid^="feedItem-"], [data-testid^="postThreadItem-"], article'
      );
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.height > 0 && rect.bottom > 40 && rect.top < window.innerHeight) {
          postEl = el;
          break;
        }
      }
    }
    const anchorHref = extractPostAnchorHref(postEl);
    const anchorTop = postEl ? postEl.getBoundingClientRect().top : null;
    window.__mtSavedLightboxScroll = {
      scrollY,
      anchorHref,
      anchorTop,
    };
  };

  const cancelPendingRestore = () => {
    const timers = window.__mtLightboxRestoreTimers;
    if (Array.isArray(timers)) {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    }
    window.__mtLightboxRestoreTimers = [];
    if (typeof window.__mtCleanupLightboxRestore === 'function') {
      const cleanup = window.__mtCleanupLightboxRestore;
      window.__mtCleanupLightboxRestore = null;
      cleanup();
    }
  };

  const applySavedScrollAnchor = () => {
    const saved = window.__mtSavedLightboxScroll;
    if (!saved || window.__mtLastLightboxOpen === true) {
      return false;
    }
    if (saved.anchorHref && typeof saved.anchorTop === 'number') {
      const links = document.querySelectorAll('a[href*="/status/"], a[href*="/post/"]');
      for (const link of links) {
        if (link.getAttribute('href') === saved.anchorHref) {
          const postEl = findPostContainer(link);
          if (postEl) {
            const rect = postEl.getBoundingClientRect();
            if (rect.height > 0) {
              const delta = rect.top - saved.anchorTop;
              if (Math.abs(delta) > 4) {
                window.scrollBy({ top: delta, behavior: 'instant' });
              }
              return true;
            }
          }
        }
      }
    }
    const currentY =
      typeof window.scrollY === 'number'
        ? window.scrollY
        : (document.scrollingElement && document.scrollingElement.scrollTop) || 0;
    if (Math.abs(currentY - saved.scrollY) > 4) {
      window.scrollTo({ top: saved.scrollY, behavior: 'instant' });
    }
    return false;
  };

  const scheduleScrollRestore = () => {
    cancelPendingRestore();
    if (!window.__mtSavedLightboxScroll) {
      return;
    }
    let userScrolled = false;
    const cleanupListeners = () => {
      window.removeEventListener('wheel', stopRestore, true);
      window.removeEventListener('touchstart', stopRestore, true);
      window.removeEventListener('keydown', stopRestore, true);
    };
    const stopRestore = () => {
      userScrolled = true;
      window.__mtSavedLightboxScroll = null;
      cancelPendingRestore();
    };
    window.__mtCleanupLightboxRestore = cleanupListeners;
    window.addEventListener('wheel', stopRestore, { capture: true, passive: true });
    window.addEventListener('touchstart', stopRestore, { capture: true, passive: true });
    window.addEventListener('keydown', stopRestore, { capture: true, passive: true });

    const delays = [60, 160, 320];
    window.__mtLightboxRestoreTimers = delays.map((delay, idx) =>
      window.setTimeout(() => {
        if (userScrolled || window.__mtLastLightboxOpen === true) {
          return;
        }
        applySavedScrollAnchor();
        if (idx === delays.length - 1) {
          window.__mtSavedLightboxScroll = null;
          cancelPendingRestore();
        }
      }, delay)
    );
  };

  const emitIfChanged = (force = false) => {
    const next = detectLightboxOpen();
    if (
      !force &&
      !next &&
      window.__mtPreExpandHoldUntil &&
      Date.now() < window.__mtPreExpandHoldUntil
    ) {
      return;
    }
    if (next) {
      window.__mtPreExpandHoldUntil = 0;
    }
    if (window.__mtLastLightboxOpen === next) {
      return;
    }
    const prev = window.__mtLastLightboxOpen;
    if (next && !window.__mtSavedLightboxScroll) {
      captureScrollAnchor(null);
    }
    window.__mtLastLightboxOpen = next;
    console.debug(next ? '__MT_MEDIA_LIGHTBOX__:1' : '__MT_MEDIA_LIGHTBOX__:0');
    if (prev === true && !next) {
      scheduleScrollRestore();
    }
  };

  if (!window.__mtLightboxObserverInstalled) {
    window.__mtLightboxObserverInstalled = true;
    let rafId = null;
    let preExpandResetTimer = null;
    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        emitIfChanged(false);
      });
    };
    const observer = new MutationObserver(schedule);
    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'aria-modal'],
      });
    }
    window.addEventListener('popstate', schedule);
    document.addEventListener('fullscreenchange', () => emitIfChanged(true));
    document.addEventListener(
      'click',
      (event) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
          return;
        }
        const target = event.target;
        if (!target || typeof target.closest !== 'function') {
          return;
        }
        if (target.closest('[data-testid="videoPlayer"], [data-testid="videoComponent"], video')) {
          return;
        }
        const svc = window.__mtMediaLightboxService || 'x';
        const isPhotoTrigger =
          svc === 'x'
            ? Boolean(target.closest('a[href*="/photo/"], [data-testid="tweetPhoto"]'))
            : svc === 'bluesky'
              ? Boolean(target.closest('[data-testid^="feedItem-"] img, [data-testid^="postThreadItem-"] img'))
              : false;
        if (!isPhotoTrigger) {
          return;
        }
        if (window.__mtLastLightboxOpen !== true) {
          captureScrollAnchor(target);
          cancelPendingRestore();
          window.__mtLastLightboxOpen = true;
          window.__mtPreExpandHoldUntil = Date.now() + 550;
          console.debug('__MT_MEDIA_LIGHTBOX__:1');
          if (preExpandResetTimer !== null) {
            window.clearTimeout(preExpandResetTimer);
          }
          preExpandResetTimer = window.setTimeout(() => {
            preExpandResetTimer = null;
            window.__mtPreExpandHoldUntil = 0;
            emitIfChanged(true);
          }, 600);
        }
      },
      true
    );
  }

  emitIfChanged(true);
})();
`;
}
