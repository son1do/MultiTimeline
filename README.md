# MultiTimeline

X（旧Twitter）の複数アカウントを独立セッションで同時に閲覧できるデスクトップアプリ（Electron + React + TypeScript）。

X API を使用せず、アカウントごとに分離された Electron WebView（`persist:account-*` パーティション）で X 公式 Web を並列表示するため、API 課金なしでホーム・通知・検索・リスト・ブックマーク・DM を利用できます。

## 主な機能

- **アカウント別セッション完全分離**: アカウントごとに独立した Cookie / ストレージ領域を割り当て、同時ログイン状態を保持。
- **マルチカラム表示**: 複数アカウントのタイムラインや、同一アカウントの複数ビュー（ホーム・通知・検索・リスト・ブックマーク・DM・カスタムURL）を横並び表示。
- **誤爆防止（閲覧専用ロック）**: カラム単位でいいね・リポスト・返信・フォロー・投稿操作を無効化可能。識別カラーバーと `RO` インジケーターで状態を一目で判別。
- **コンパクト表示（CSS 注入）**: X 公式の左右サイドバーを非表示にし、狭いカラム幅でもタイムラインを最大化。
- **未読バッジ＆デスクトップ通知**: コンパクト表示 ON のままでも通知・DM の未読件数を検知し、トップバーとカラムヘッダーへバッジ表示（クリックで通知/DMへ即移動）。未読増加時はアカウント名付きで Windows デスクトップ通知を発行（アカウント単位で ON/OFF 切替可能）。
- **レイアウト操作と自動保存**: カラムのドラッグリサイズ（320px〜760px）、並び替え、アカウント絞り込み、自動更新タイマー、全カラム一括リロード / 先頭へ戻る、ダーク / ライトテーマ切替に対応。設定はアプリ終了後も自動復元。
- **安全なリンク・認証制御**: X 以外の外部リンクは OS の既定ブラウザで起動。X / Google / Apple の認証ポップアップはログインフローを妨げないよう許可。

## 技術スタック

- Electron 36
- React 19 + TypeScript 5
- Vite 6
- Lucide React

## セットアップと起動

```bash
npm install
```

> **補足（npm 12 環境で postinstall がブロックされた場合）**
> `electron` または `esbuild` のバイナリ取得スクリプトがブロックされた場合は、以下を実行して有効化してください。
>
> ```bash
> node node_modules/esbuild/install.js
> node node_modules/electron/install.js
> ```

### 開発モードで起動

```bash
npm run dev
```

### ビルドして起動

```bash
npm run build
npm start
```

### Windows 向け exe ビルド（インストーラー版 & ポータブル版）

```bash
npm run dist
```

1 回のビルドで `release/` 配下に以下の両方が生成されます。

- `MultiTimeline-Setup-<version>.exe`（NSIS インストーラー版）
- `MultiTimeline-Portable-<version>.exe`（インストール不要のポータブル版）

### 型チェック

```bash
npm run typecheck
```
