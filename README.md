# MultiTimeline

X（旧Twitter）・Bluesky・Threads・Mastodon・Misskey・Instagram・Reddit・Tumblr の複数アカウントを独立セッションで同時に閲覧できるデスクトップアプリ（Electron + React + TypeScript）。

外部 API を使用せず、アカウントごとに分離された Electron WebView（`persist:account-*` パーティション）で各 SNS 公式 Web を並列表示するため、API 課金なしでホーム・通知・検索・リスト・ブックマーク／フィード・DM／チャットを利用できます。

## 主な機能

- **8 大 SNS マルチサービス対応**: 1 つのワークスペース上に X / Bluesky / Threads / Mastodon（任意サーバー URL）/ Misskey（任意サーバー URL）/ Instagram / Reddit / Tumblr の複数アカウントを混在させて横並び表示可能。アカウントごとに独立した Cookie / ストレージ領域を割り当て、同時ログイン状態を保持。
- **マルチカラム表示**: 複数アカウントのタイムラインや、同一アカウントの複数ビュー（ホーム・通知・検索・リスト・ブックマーク・DM・カスタムURL）を横並び表示。
- **ワークスペース（プリセット）切替**: 「仕事用」「情報収集用」「イベント監視用」などカラム構成一式を名前付きプリセットとして複数保存し、トップバーからワンクリックでレイアウト全体を切替可能（作成・複製・名前変更・削除に対応）。
- **誤爆防止（閲覧専用ロック & クロスポスト）**: カラム単位でいいね・リポスト・返信・フォロー・投稿操作および投稿ボックス表示・ショートカットキーを無効化可能（アンバーティントと `RO` バッジで判別）。トップバーの「投稿（`Ctrl+Shift+P`）」から本文入力＆各 SNS の文字数上限チェック付きで複数アカウントの投稿画面へ同時流し込み可能。
- **クロスサービス一括検索（`Ctrl+K`）**: 検索キーワードを入力して選んだ X / Bluesky / Threads / Mastodon / Misskey / Instagram / Reddit / Tumblr アカウントの検索カラムを一括展開し、複数 SNS の反応を横並び比較可能。
- **コンパクト表示（CSS 注入）**: X 公式の左右サイドバーを非表示にし、狭いカラム幅でもタイムラインを最大化。
- **未読バッジ＆デスクトップ通知・通知履歴ドロワー**: コンパクト表示 ON のままでも通知・DM の未読件数を検知し、トップバー・カラムヘッダー・システムトレイアイコン（未読ドット重ね表示）へ反映。未読増加時はアカウント名付きで Windows デスクトップ通知を発行（アカウント別の通知／DM 個別 ON/OFF、通知種別フィルタ［返信・いいね・リポスト・フォロー］、通常通知／DM 別のサイレント［無音］設定に対応）。検知した通知・DM はアカウント横断の**通知履歴ドロワー（統合インボックス）**に時系列保存され、種別・アカウント絞り込み・クリックでの該当カラム即ジャンプ・トップバーからの**全未読一括既読**が可能。
- **レイアウト操作と自動保存**: カラムのドラッグリサイズ（320px〜760px・数値 HUD & 40px スナップ）、カラム個別ズーム倍率（75%〜130%、設定パネル＆`Ctrl+ホイール`）、メディア表示時のカラム自動フル展開（画像・動画拡大時にウィンドウ全体へ自動展開＆ヘッダーの手動拡大トグル）、カラムヘッダー右クリックメニュー（複製・再読み込み・検索・ロック切替・独立ウィンドウでのログイン等）、カラム内テキスト検索バー（`Ctrl+F`）、一括幅揃え（ウィンドウ均等割／440px 統一）、ヘッダードラッグによる並び替え、アカウント並び替え＆個別表示／非表示トグル（プリセットごとに永続化）、アカウント別キャッシュ容量表示＆キャッシュのみ削除（ログイン維持）、カラム別音声ミュート、クリーン表示（プロモーション投稿・ミュートワード非表示）、現在ページ見出し表示、安全ガード付き自動更新＆PC スリープ復帰時自動再同期、オフライン検知＆復帰時エラーカラム自動再読み込み、アプリ内アップデート確認（GitHub Releases 最新版通知）、システムトレイ常駐＆Windows 自動起動、JSON 設定エクスポート／インポート、4 テーマ（Obsidian / Midnight Slate / Crisp Light / Warm Paper）＋OS 連動切替に対応。ワークスペース設定とウィンドウ位置・サイズ・最大化状態を自動復元。
- **拡張右クリックメニュー**: WebView 内の右クリックから「画像を原寸で保存」「画像・リンク URL をコピー」「このリンク／ページを別アカウントで開く」「外部ブラウザで開く」を直接実行可能。
- **キーボードショートカット**: `Ctrl+R`（全カラム再読み込み）、`Ctrl+1〜9`（カラムへフォーカス＆スクロール）、`Ctrl+F`（カラム内テキスト検索）、`Ctrl+Shift+L`（フォーカス中カラムの閲覧専用ロック切替）、`Ctrl+Shift+T`（全カラム先頭へ移動）、`Ctrl+Shift+P`（クイックポスト／クロスポスト）、`Ctrl+Shift+N`（通知履歴ドロワー開閉）、`Ctrl+K`（クロスサービス一括検索）、`Ctrl+N`（カラム追加）、`Ctrl+/`（ショートカット一覧）。
- **安全なリンク・認証制御**: X 以外の外部リンクは OS の既定ブラウザで起動。X / Google / Apple の認証ポップアップはログインフローを妨げないよう許可。

## ダウンロード（リリース版）

Windows 向けのビルド済み実行ファイルは [GitHub Releases（最新版）](https://github.com/son1do/MultiTimeline/releases/latest) からダウンロードできます（過去のバージョンは [Releases 一覧](https://github.com/son1do/MultiTimeline/releases) を参照）。

最新リリースの **Assets** から、用途に合わせていずれかの `.exe` を取得してください。

- **`MultiTimeline-Setup-<version>.exe`（インストーラー版）**: 通常のアプリとしてインストールし、スタートメニューやデスクトップショートカットから起動したい場合におすすめです。
- **`MultiTimeline-Portable-<version>.exe`（ポータブル版）**: インストール不要で、ダウンロードした `.exe` をそのまま実行できます。

> **初回起動時の注意（Windows SmartScreen）**
> コード署名を行っていないため、初回起動時に「Windows によって PC が保護されました」と表示される場合があります。その場合は **「詳細情報」** → **「実行」** を選択して起動してください。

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

## 自動リリース（GitHub Actions）

- **タグプッシュ時自動リリース**（[.github/workflows/release-on-tag.yml](.github/workflows/release-on-tag.yml)）: `v*` タグをプッシュすると Windows ランナー上でインストーラー版＆ポータブル版 `.exe` を自動ビルドし、該当タグの GitHub Release へ自動作成・添付します（既存 Release がある場合は `--clobber` で上書き添付）。
- **自動週次リリース**（[.github/workflows/weekly-release.yml](.github/workflows/weekly-release.yml)）: 毎週月曜 09:00（JST）に前回タグ以降の新規コミットがある場合のみ自動で以下を実行します。

1. `package.json` のパッチバージョンをインクリメントしてコミット＆タグ作成（例: `v0.1.0` → `v0.1.1`）
2. Windows ランナー上で型チェック・インストーラー版＆ポータブル版 `.exe` をビルド
3. 両 `.exe` を添付した GitHub Release を自動公開（手動実行 `workflow_dispatch` にも対応）
