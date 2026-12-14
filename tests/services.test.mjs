import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACCENT_COLOR_ORDER,
  ACCENT_COLORS,
  THEME_META,
} from "../shared/themes.ts";
import {
  countServiceChars,
  getAccountService,
  getServiceComposeUrl,
  getServiceSearchUrl,
  getServiceViewPresets,
  normalizeInstanceOrigin,
  SERVICE_ORDER,
  stripTrackingParams,
} from "../shared/services.ts";

describe("shared/services core logic", () => {
  it("resolves all 8 built-in services and falls back to x", () => {
    assert.equal(SERVICE_ORDER.length, 8);
    for (const svc of SERVICE_ORDER) {
      assert.equal(getAccountService({ service: svc }), svc);
    }
    assert.equal(getAccountService(null), "x");
    assert.equal(getAccountService({ service: undefined }), "x");
  });

  it("weights Japanese full-width chars as 2 and URLs as 23 on X", () => {
    assert.equal(countServiceChars("x", "hello"), 5);
    assert.equal(countServiceChars("x", "あいう"), 6);
    assert.equal(countServiceChars("x", "テスト https://example.com/very/long/path?a=1"), 6 + 1 + 23);
    assert.equal(countServiceChars("bluesky", "あいう"), 3);
    assert.equal(countServiceChars("misskey", "テスト🎉"), 4);
  });

  it("normalizes custom instance origins for Mastodon and Misskey only", () => {
    assert.equal(
      normalizeInstanceOrigin("mastodon", "mstdn.jp/about"),
      "https://mstdn.jp",
    );
    assert.equal(
      normalizeInstanceOrigin("misskey", "https://misskey.design/notes/123"),
      "https://misskey.design",
    );
    assert.equal(
      normalizeInstanceOrigin("mastodon", "javascript:alert(1)"),
      "https://mastodon.social",
    );
    assert.equal(
      normalizeInstanceOrigin("x", "https://evil.example"),
      "https://x.com",
    );
  });

  it("builds search, compose, and preset URLs for all 8 services", () => {
    assert.equal(
      getServiceSearchUrl("x", "TypeScript"),
      "https://x.com/search?q=TypeScript&f=live",
    );
    assert.equal(
      getServiceSearchUrl("reddit", "electron"),
      "https://www.reddit.com/search/?q=electron&sort=new",
    );
    assert.equal(
      getServiceSearchUrl("tumblr", "art"),
      "https://www.tumblr.com/search/art",
    );
    assert.equal(
      getServiceComposeUrl("x", undefined, "hello"),
      "https://x.com/intent/post?text=hello",
    );
    assert.equal(
      getServiceComposeUrl("reddit", undefined, "draft"),
      "https://www.reddit.com/submit?text=draft",
    );

    for (const svc of SERVICE_ORDER) {
      const presets = getServiceViewPresets(svc);
      assert.ok(presets.home.defaultUrl.startsWith("https://"));
      assert.ok(presets.notifications.defaultUrl.startsWith("https://"));
      assert.ok(presets.custom.defaultUrl.startsWith("https://"));
    }
  });

  it("keeps accent color order and palette definitions consistent", () => {
    assert.equal(ACCENT_COLOR_ORDER.length, 14);
    assert.equal(Object.keys(ACCENT_COLORS).length, ACCENT_COLOR_ORDER.length);
    for (const colorId of ACCENT_COLOR_ORDER) {
      const entry = ACCENT_COLORS[colorId];
      assert.ok(entry);
      assert.match(entry.hex, /^#[0-9A-Fa-f]{6}$/);
    }
    for (const mode of ["dark", "slate", "light", "paper", "system"]) {
      assert.ok(THEME_META[mode].label.length > 0);
    }
  });

  it("strips tracking parameters while preserving meaningful query params", () => {
    assert.equal(
      stripTrackingParams("https://x.com/user/status/12345?s=20&t=abcdef"),
      "https://x.com/user/status/12345",
    );
    assert.equal(
      stripTrackingParams("https://x.com/search?q=electron&f=live&s=20&utm_source=web"),
      "https://x.com/search?q=electron&f=live",
    );
    assert.equal(
      stripTrackingParams("https://www.instagram.com/p/ABC123/?igsh=xyz999"),
      "https://www.instagram.com/p/ABC123/",
    );
    assert.equal(
      stripTrackingParams("https://www.reddit.com/r/typescript/comments/1/?share_id=aa&rdt=123"),
      "https://www.reddit.com/r/typescript/comments/1/",
    );
  });
});
