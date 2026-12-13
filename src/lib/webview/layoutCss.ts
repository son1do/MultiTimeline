import type { ServiceKind } from '../../../shared/types';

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

