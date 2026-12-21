<p align="center">
  <img src="build/icon.png" alt="MultiTimeline Icon" width="96" height="96" />
</p>

<h1 align="center">MultiTimeline</h1>

<p align="center">
  <strong>X・Bluesky・Threads・Mastodon・Misskey・Instagram・Reddit・Tumblr</strong><br />
  8 大 SNS・複数アカウントを独立セッションで 1 画面並列閲覧できる Windows デスクトップアプリ（Electron + React + TypeScript）
</p>

<p align="center">
  <img src="docs/images/overview.png" alt="MultiTimeline マルチカラム画面" width="100%" />
</p>

外部 API を使用せず、アカウントごとに分離された Electron WebView（`persist:account-*` パーティション）で各 SNS 公式 Web を並列表示するため、API 課金なしでホーム・通知・検索・リスト・ブックマーク／フィード・DM／チャットを利用できます。

## スクリーンショット

| 誤爆防止「閲覧専用ロック (RO)」＆クロスポスト | 統合通知インボックス＆おやすみモード |
| :---: | :---: |
| ![閲覧専用ロック＆クロスポスト](docs/images/quick-post.png) | ![統合通知インボックス＆おやすみモード](docs/images/notifications.png) |

## 主な機能

- **8 大 SNS マルチサービス対応**: X / Bluesky / Threads / Mastodon（任意サーバー URL）/ Misskey（任意サーバー URL）/ Instagram / Reddit / Tumblr の複数アカウントを 1 つのワークスペース上に混在表示可能。アカウントごとに独立した Cookie / ストレージ領域（`persist:account-*`）と **14 色の識別カラー**・単色 SVG アイコンを割り当て。
- **マルチカラム＆ワークスペースプリセット**: ホーム・通知・検索・リスト・ブックマーク／フィード・DM／チャット・カスタム URL（元のカスタム URL へ 1 クリック復帰ボタン・**カラム別任意ラベル**・**お気に入り URL ブックマーク**・**削除時の元に戻すトースト**付き）を横並び表示。カラム構成一式を名前付きプリセットとして複数保存・切替可能（作成・複製・名前変更・削除・アカウント別表示／非表示をプリセットごとに永続化）。
- **誤爆防止（閲覧専用ロック & クロスポスト）**: カラム単位でいいね・リポスト・返信・フォロー・投稿操作とショートカットキーを無効化（アンバーティント＆`RO` バッジ表示）。`Ctrl+Shift+P` のクイックポスト／クロスポストでは下書き・選択アカウント自動記憶と各 SNS の文字数上限チェック付きで複数アカウントへ同時流し込み可能。
- **クロスサービス一括検索（`Ctrl+K`）**: 検索キーワードを入力して選んだ複数 SNS アカウントの検索カラムを一括展開し、反応を横並び比較可能。
- **未読通知＆通知履歴ドロワー（統合インボックス）**: コンパクト表示 ON のまま通知・DM 未読件数を検知し、トップバー・カラムヘッダー・システムトレイへ反映。Windows デスクトップ通知はクリックで該当アカウントの通知／DM カラムへ自動ジャンプ（アカウント別 ON/OFF、種別フィルタ［返信・いいね・リポスト・フォロー］、サイレント設定、**カスタム通知効果音**、**おやすみモード［30 分／1 時間／手動／時間帯自動スケジュール］**、**キーワードアラート（強調ハイライト＆新着通知）**、一括既読、キーワード絞り込み、**時刻グルーピング＆キーボード操作（`↑`/`↓`/`Enter`/`R`）**、**既読消化率プログレスバー＆CSV/JSON エクスポート**に対応）。
- **表示・操作・省メモリ最適化**:
  - コンパクト表示（サイドバー非表示）、4 テーマ（Obsidian / Midnight Slate / Crisp Light / Warm Paper）＋OS 連動＆WebView 背景色統一、**全 SNS 統一フォント設定**、静音ヘッダー（ホバー展開）、デッキ下部ミニマップバー、トップバーホイール横スクロール、**常に最前面に表示（Always on Top）**、**狭幅ウィンドウ時のモバイルタブ切替モード自動変身**。
  - ドラッグリサイズ（320px〜760px・40px スナップ・**画面幅均等フィット＆定型幅一括揃え**）、カラム個別ズーム（75%〜130%・`Ctrl+ホイール`・**全カラム一括ズーム同期**）、**プリセット別横スクロール位置自動復元**、**ヘッダーダブルクリック先頭スクロール＆復帰**、メディア表示時の自動フル展開（`Esc` 解除＆手動トグル）、カラム内検索（`Ctrl+F`）、音声ミュート、クリーン表示（広告・ミュートワード非表示）。
  - 非表示アカウントカラムの省メモリ休止モード、**WebView メモリ上限自動ガード**、**可視カラム優先の段階ロード**、**WebView メモリ使用量モニター＆手動リフレッシュ**、**起動・カラム読込パフォーマンス診断＆プライバシー保護済み診断ログコピー**、WebView クラッシュ（`render-process-gone`）時の自動復旧ガード、オフライン検知＆復帰時段階リロード、**X / Bluesky / Mastodon / Misskey 向けソフト自動更新（±18% ジッター・同サービス分散・放置時自動スローダウン・エラー時自動バックオフ・X バナー待機のみモード付き）**・非表示／検証画面時の一時停止・スリープ復帰時分散再同期、**X の View 数（インプレッション）狭幅補完＆バズ強調表示**。
- **バックアップ＆システム統合**: JSON 設定エクスポート／インポートに加え、**パスワード暗号化バックアップ（AES-256-GCM）**・構成変更前の自動世代バックアップ（最大 5 世代）と設定画面からのワンクリック復元に対応。システムトレイ常駐（トレイから最前面切替・おやすみモード・一括再読込・クイックポスト実行可能）、Windows 自動起動、アカウント別キャッシュ容量表示＆キャッシュのみ削除、**GitHub Releases アプリ内ワンクリックアップデート（進捗表示付き）**を搭載。
- **拡張右クリックメニュー＆マルチ画像ギャラリー**: WebView 内の右クリックから「**ギャラリーで拡大表示**（複数画像の原寸表示・左右矢印キー切替・ズーム・即コピー＆原寸保存）」「**画像をコピー**」「画像を原寸で保存（X / Bluesky / Reddit / Tumblr 高解像度化）」「画像・リンク URL をコピー（**クリーン URL 自動除去**）」「このリンク／ページを別アカウントで開く」「外部ブラウザで開く」を実行可能。カラムヘッダー右クリックメニュー（複製・再読み込み・検索・ロック・独立ウィンドウログイン等）も搭載。
- **キーボードショートカット**: `Ctrl+R`（全カラム再読み込み）、`Ctrl+1〜9`（カラムへフォーカス＆スクロール）、`Ctrl+Alt+1〜9`（ワークスペースプリセット瞬時切替）、`Ctrl+Shift+←/→`（アクティブカラムの左右移動）、`Alt+←/→`（アクティブカラム内の戻る／進む）、`Ctrl+F`（カラム内テキスト検索・履歴＆大小文字区別）、`Ctrl+Shift+L`（閲覧専用ロック切替）、`Ctrl+Shift+T`（全カラム先頭へ移動）、`Ctrl+Shift+P`（クイックポスト／クロスポスト）、`Ctrl+Shift+N`（通知履歴ドロワー開閉）、`Ctrl+K`（クロスサービス一括検索）、`Ctrl+N`（カラム追加）、`Ctrl+/`（ショートカット一覧）、`Esc`（カラム全画面展開・ギャラリーの解除）。
- **安全なリンク・認証制御**: 外部リンクは OS 既定ブラウザで起動し、各 SNS・Google・Apple の認証ポップアップはログインフローを妨げないよう許可。

## ダウンロード（リリース版）

Windows 向けのビルド済み実行ファイルは [GitHub Releases（最新版）](https://github.com/son1do/MultiTimeline/releases/latest) からダウンロードできます（過去のバージョンは [Releases 一覧](https://github.com/son1do/MultiTimeline/releases) を参照）。

最新リリースの **Assets** から、用途に合わせていずれかの `.exe` を取得してください。

- **`MultiTimeline-Setup-<version>.exe`（インストーラー版）**: 通常のアプリとしてインストールし、スタートメニューやデスクトップショートカットから起動したい場合におすすめです。
- **`MultiTimeline-Portable-<version>.exe`（ポータブル版）**: インストール不要で、ダウンロードした `.exe` をそのまま実行できます。

> **初回起動時の注意（Windows SmartScreen）**
> コード署名を行っていないため、初回起動時に「Windows によって PC が保護されました」と表示される場合があります。その場合は **「詳細情報」** → **「実行」** を選択して起動してください。

## 技術スタック

- Electron 45
- React 19 + TypeScript 7
- Vite 8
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
- **自動週次リリース**（[.github/workflows/weekly-release.yml](.github/workflows/weekly-release.yml)）: 毎週月曜 12:37（JST、予備 18:37 JST）に前回タグ以降の新規コミットがある場合のみ自動で以下を実行します。

1. `package.json` と最新タグの大きい方からパッチバージョンをインクリメント（例: `v0.1.0` → `v0.1.1`）
2. Windows ランナー上で型チェック・テスト・インストーラー版＆ポータブル版 `.exe` をビルド
3. リリースブランチ（`release/vX.Y.Z`）から `main` へのバージョン更新 PR（Auto-Merge 付き）を作成しつつ、タグ作成と両 `.exe` を添付した GitHub Release を自動公開（手動実行 `workflow_dispatch` にも対応）
