# MultiTimeline Feedback Worker (Cloudflare Workers → Discord Webhook)

MultiTimeline アプリ内のお問い合わせフォーム（バグ報告・機能改善要望）からの送信を安全に受け取り、Cloudflare の Secret に隠蔽した Discord Webhook へ転送する中継 Worker です。

## デプロイ手順（初回 1 回のみ）

```bash
cd feedback-worker
npm install
npx wrangler login
npx wrangler secret put DISCORD_FEEDBACK_WEBHOOK_URL
npx wrangler deploy
```

1. `wrangler secret put DISCORD_FEEDBACK_WEBHOOK_URL` のプロンプトに Discord サーバーで作成した Webhook URL を貼り付けます。
2. `wrangler deploy` 後に表示される URL（例: `https://multitimeline-feedback-worker.<your-subdomain>.workers.dev`）に `/api/feedback` を付けた値を、MultiTimeline 側の `electron/feedbackClient.ts`（`DEFAULT_FEEDBACK_ENDPOINT`）または環境変数 `MULTITIMELINE_FEEDBACK_URL` に設定します。

## セキュリティ設計

- Discord Webhook URL は Cloudflare Workers の Secret にのみ保存され、アプリ（`.exe`）や Git リポジトリには一切含まれません。
- 同一 IP から 60 秒あたり最大 3 件のレート制限・32 KB ペイロード上限・ハニーポット・`@everyone` / `@here` メンション無効化（`allowed_mentions: { parse: [] }`）を備えています。
