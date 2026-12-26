import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, CheckCheck, ExternalLink, RefreshCw, Rss } from 'lucide-react';
import type { RssFeedResult } from '../../shared/types';

const RSS_READ_LINKS_KEY = 'multitimeline:rss-read-links';
const MAX_RSS_READ_LINKS = 500;

function loadReadLinks(): Set<string> {
  try {
    const raw = window.localStorage.getItem(RSS_READ_LINKS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // Ignore storage errors
  }
  return new Set();
}

function saveReadLinks(links: Set<string>): void {
  try {
    const trimmed = Array.from(links).slice(-MAX_RSS_READ_LINKS);
    window.localStorage.setItem(RSS_READ_LINKS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage errors
  }
}

interface RssFeedViewProps {
  feedUrl: string;
  reloadSignal: number;
  autoRefreshSec: number;
  onSaveReadLater?: (payload: { url: string; title: string; snippet?: string }) => void;
}

function formatPublishedLabel(raw: string | undefined, nowMs: number): string {
  if (!raw) {
    return '';
  }
  const time = Date.parse(raw);
  if (!Number.isFinite(time)) {
    return raw.slice(0, 16);
  }
  const diffMin = Math.max(0, Math.floor((nowMs - time) / 60_000));
  if (diffMin < 60) {
    return `${diffMin}分前`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return `${diffHour}時間前`;
  }
  return new Date(time).toLocaleDateString('ja-JP', {
    month: 'numeric',
    day: 'numeric',
  });
}

export function RssFeedView({
  feedUrl,
  reloadSignal,
  autoRefreshSec,
  onSaveReadLater,
}: RssFeedViewProps) {
  const [data, setData] = useState<RssFeedResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [readLinks, setReadLinks] = useState<Set<string>>(() => loadReadLinks());
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const unreadCount = useMemo(() => {
    if (!data?.items.length) {
      return 0;
    }
    return data.items.reduce((sum, item) => sum + (readLinks.has(item.link) ? 0 : 1), 0);
  }, [data, readLinks]);

  const markLinkRead = (link: string) => {
    const merged = loadReadLinks();
    if (merged.has(link) && readLinks.has(link)) {
      return;
    }
    merged.add(link);
    saveReadLinks(merged);
    setReadLinks(merged);
    window.dispatchEvent(new CustomEvent('multitimeline:rss-read-updated'));
  };

  const markAllRead = () => {
    if (!data?.items.length) {
      return;
    }
    const merged = loadReadLinks();
    for (const item of data.items) {
      merged.add(item.link);
    }
    saveReadLinks(merged);
    setReadLinks(merged);
    window.dispatchEvent(new CustomEvent('multitimeline:rss-read-updated'));
  };

  useEffect(() => {
    mountedRef.current = true;
    const handleSyncReadLinks = () => {
      setReadLinks(loadReadLinks());
    };
    window.addEventListener('multitimeline:rss-read-updated', handleSyncReadLinks);
    const clockTimer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 60_000);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('multitimeline:rss-read-updated', handleSyncReadLinks);
      window.clearInterval(clockTimer);
    };
  }, []);

  const loadFeed = useCallback(async () => {
    if (!window.desktop) {
      setLoading(false);
      return;
    }
    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const result = await window.desktop.fetchRssFeed(feedUrl);
      if (mountedRef.current && seq === requestSeqRef.current) {
        setData(result);
        setNowTick(Date.now());
      }
    } finally {
      if (mountedRef.current && seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [feedUrl]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed, reloadSignal]);

  useEffect(() => {
    if (autoRefreshSec <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void loadFeed();
      }
    }, Math.max(60, autoRefreshSec) * 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [autoRefreshSec, loadFeed]);

  const openLink = (url: string) => {
    markLinkRead(url);
    if (window.desktop) {
      void window.desktop.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="rss-feed-view">
      <div className="rss-feed-bar">
        <span className="rss-feed-title" title={feedUrl}>
          <Rss size={12} strokeWidth={1.9} />
          <span>{data?.feedTitle || feedUrl}</span>
          {unreadCount > 0 && (
            <span className="rss-unread-badge" title={`未読 ${unreadCount} 件`}>
              {unreadCount}
            </span>
          )}
        </span>
        <div className="rss-feed-card-actions">
          {unreadCount > 0 && (
            <button
              type="button"
              className="icon-btn"
              onClick={markAllRead}
              title="表示中の記事をすべて既読にする"
              aria-label="表示中の記事をすべて既読にする"
            >
              <CheckCheck size={12} strokeWidth={1.85} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            disabled={loading}
            onClick={() => void loadFeed()}
            title="フィードを再取得"
            aria-label="フィードを再取得"
          >
            <RefreshCw size={12} strokeWidth={1.85} />
          </button>
        </div>
      </div>

      {data?.error ? (
        <div className="rss-feed-state">
          <p>{data.error}</p>
          <button type="button" className="btn" onClick={() => void loadFeed()}>
            再試行
          </button>
        </div>
      ) : loading && !data ? (
        <div className="rss-feed-state">
          <p>RSS / Atom フィードを読み込み中…</p>
        </div>
      ) : (data?.items.length ?? 0) === 0 ? (
        <div className="rss-feed-state">
          <p>表示できる記事がありません</p>
        </div>
      ) : (
        <div className="rss-feed-list">
          {data!.items.map((item, idx) => {
            const isRead = readLinks.has(item.link);
            return (
            <article
              key={`${item.link}-${idx}`}
              className="rss-feed-card"
              data-read={isRead}
            >
              <div className="rss-feed-card-body">
                {item.thumbnailUrl && (
                  <img
                    src={item.thumbnailUrl}
                    alt=""
                    className="rss-feed-thumb"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
                <div className="rss-feed-card-main">
                  <div className="rss-feed-card-top">
                    <button
                      type="button"
                      className="rss-feed-item-title"
                      onClick={() => openLink(item.link)}
                    >
                      {item.title}
                    </button>
                    <div className="rss-feed-card-actions">
                      {onSaveReadLater && (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() =>
                            onSaveReadLater({
                              url: item.link,
                              title: item.title,
                              snippet: item.summary,
                            })
                          }
                          title="あとで読むに保存"
                          aria-label="あとで読むに保存"
                        >
                          <Bookmark size={12} strokeWidth={1.75} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => openLink(item.link)}
                        title="外部ブラウザで開く"
                        aria-label="外部ブラウザで開く"
                      >
                        <ExternalLink size={12} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                  {item.summary && <p className="rss-feed-summary">{item.summary}</p>}
                  {item.publishedAt && (
                    <span className="rss-feed-date">
                      {formatPublishedLabel(item.publishedAt, nowTick)}
                    </span>
                  )}
                </div>
              </div>
            </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
