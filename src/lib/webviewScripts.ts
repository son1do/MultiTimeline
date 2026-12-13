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
  [data-testid="SideNav_NewTweet_Button"],
  [data-testid="tweetTextarea_0"],
  [data-testid="tweetTextarea_0RichTextInputContainer"],
  [data-testid$="-follow"],
  [data-testid$="-unfollow"],
  a[href="/compose/post"],
  a[href="/compose/tweet"] {
    pointer-events: none !important;
    opacity: 0.3 !important;
    filter: grayscale(1) !important;
    cursor: not-allowed !important;
  }
`;

export const SCROLL_TO_TOP_SCRIPT = `
  window.scrollTo({ top: 0, behavior: 'smooth' });
`;
