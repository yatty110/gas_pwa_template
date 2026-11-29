# GitHub Pages (PWA) + Google Apps Script (JSON API) Template

スマートフォンでホーム画面に追加 (PWA化) できる静的フロントエンドを **GitHub Pages** (`docs/`) に配置し、**Google Apps Script (GAS)** (`gas/`) を JSON API 専用バックエンドとして利用するための最小テンプレートです。

別アプリの土台としてそのまま複製して使えるよう、サンプル機能は **GET 疎通確認 (`health`)** と **POST 疎通確認 (`echo`)** だけの軽量構成に絞っています。

- GAS へのソース反映は **`clasp`** (`@google/clasp`) で管理します。
- GitHub Pages への公開は **GitHub Actions** (`.github/workflows/deploy-pages.yml`) で自動化しています。
- ローカルでの動作確認は **`npm run dev`** で起動できます。

## ディレクトリ構成

```text
.
├── .clasp.json.example             # .clasp.json のひな形 (実際の .clasp.json は .gitignore 対象)
├── .claspignore                    # clasp push 対象のフィルタ (gas/ 基準)
├── .github/
│   └── workflows/
│       └── deploy-pages.yml        # GitHub Pages 自動デプロイ用ワークフロー
├── .gitignore
├── package.json                    # ローカル起動・clasp 実行用 npm scripts
├── README.md
├── scripts/
│   └── dev-server.mjs              # npm run dev 用の依存ゼロ静的サーバー
├── docs/                           # GitHub Pages の公開対象ディレクトリ
│   ├── .nojekyll                   # Jekyll 処理を無効化
│   ├── index.html                  # トップページ (ツール機能のみ表示)
│   ├── settings.html               # API接続設定ページ (GAS URL / APIトークン設定)
│   ├── offline.html                # オフライン時フォールバック画面
│   ├── manifest.webmanifest        # 相対パス (./) 対応の Web App Manifest
│   ├── sw.js                       # App Shell キャッシュ用 Service Worker
│   ├── styles/
│   │   └── app.css                 # モバイル対応CSS (ダークモード・safe-area対応)
│   ├── scripts/
│   │   ├── config.js               # GAS URL / トークンの localStorage 管理と検証
│   │   ├── api-client.js           # GAS制約対応の fetch クライアント
│   │   ├── pwa.js                  # SW登録・インストールボタン制御
│   │   ├── app.js                  # トップページ用ロジック (実アプリではここを書き換え)
│   │   └── settings.js             # API接続設定ページ用ロジック
│   └── icons/                      # PWA用 PNG アイコン一式
│       ├── icon-192.png
│       ├── icon-512.png
│       ├── icon-maskable-512.png
│       └── apple-touch-icon.png
└── gas/                            # clasp の rootDir (GAS バックエンドソース)
    ├── appsscript.json             # GAS マニフェスト
    └── Code.gs                     # doGet (health) / doPost (認証 + echo)
```

## この構成で必須となる設計制約 (テンプレートに組み込み済み)

1. **GAS は CORS プリフライト (`OPTIONS`) に応答できない**
   - `Content-Type: application/json` や `Authorization` ヘッダを付けるとブラウザが `OPTIONS` を送り、必ず CORS エラーで失敗します。
   - このテンプレートでは `POST` に `Content-Type: text/plain;charset=utf-8` を使い、JSON 文字列をボディに載せ、`token` もボディに含めています (`docs/scripts/api-client.js`)。
   - よくある誤った回避策である `mode: "no-cors"` はレスポンスの中身 (JSON) が一切読めなくなるため使っていません。

2. **GAS のレスポンスは HTTP 200 固定**
   - `ContentService` は 400 / 401 / 500 などの HTTP ステータスコードを任意に返せません。
   - すべての API 応答を `{ "ok": true | false, "data": ..., "error": { "code": "...", "message": "..." } | null }` に統一しています。

3. **クロスオリジン `fetch` には「アクセスできるユーザー: 全員」が必須**
   - 「自分のみ」や「組織内の全員」にすると Google ログイン画面へのリダイレクトが CORS でブロックされます。
   - 全員公開の URL になるため、GAS 側で必ずリクエストを検証してください。このテンプレートでは `API_TOKEN` が未設定の場合、`health` 以外の全アクションを拒否 (fail-closed) する仕様にしています。
   - 固定トークンを GitHub Pages のソースコードに直書きすると公開リポジトリから漏えいするため、端末の `localStorage` に手入力で保存する設計にしています。

4. **GitHub Pages のサブパス配置 (`https://<user>.github.io/<repo>/`)**
   - `manifest.webmanifest` の `id` / `start_url` / `scope`、`sw.js` のキャッシュ対象、HTML 内のリンクはすべて相対パス (`./`) で記述しています。

5. **Service Worker で GAS API をキャッシュしない**
   - `docs/sw.js` は同一オリジンの静的アセットのみキャッシュし、クロスオリジン (`script.google.com` など) と `POST` リクエストは素通りさせます。

## セットアップ手順

### 0. 前提環境

- Node.js 20.0.0 以上 (`@google/clasp` v3 の要件)
- 依存パッケージ (`@google/clasp`) をインストールします。

```bash
npm install
```

### 1. `clasp` で GAS バックエンドをセットアップ・デプロイする

1. Google Apps Script のユーザー設定ページ (https://script.google.com/home/usersettings) を開き、**Google Apps Script API** をオンにします。
2. `clasp` で Google アカウントにログインします。

```bash
npm run gas:login
```

3. GAS プロジェクトを紐付けます (A または B のどちらか)。

- **A. 新しく GAS プロジェクトを作成する場合**

```bash
npx clasp create-script --type standalone --title "GAS PWA API" --rootDir gas
```

  注意: `create-script` (エイリアス: `create`) は `gas/appsscript.json` を `webapp` 設定のない初期内容で上書きします。`npm run gas:push` の前に、Git 管理下であれば `git checkout -- gas/appsscript.json` で戻すか、`gas/appsscript.json` が以下の内容になっていることを確認してください。

```json
{
  "timeZone": "Asia/Tokyo",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "webapp": {
    "executeAs": "USER_DEPLOYING",
    "access": "ANYONE_ANONYMOUS"
  }
}
```

- **B. 既存の GAS プロジェクトを使う場合**
  `.clasp.json.example` を `.clasp.json` にコピーし、`scriptId` を GAS プロジェクトのスクリプト ID に書き換えます (`.clasp.json` は `.gitignore` 対象です)。

```bash
cp .clasp.json.example .clasp.json
```

4. `gas/` のコードとマニフェスト (`gas/appsscript.json`) を GAS へ push します。

```bash
npm run gas:push
```

5. `clasp` で初回ウェブアプリデプロイを作成します。

```bash
npx clasp create-deployment --description "Initial release"
```

- `gas/appsscript.json` に `webapp` 設定 (`executeAs: "USER_DEPLOYING"`, `access: "ANYONE_ANONYMOUS"`) が含まれているため、このコマンドでバージョン作成とウェブアプリデプロイが同時に行われます (エイリアス: `npx clasp deploy -d "Initial release"`)。
- 出力に表示される `<deploymentId>` (`AKfycb...` で始まる文字列) を控えます。ウェブアプリの本番 URL は以下になります。

```text
https://script.google.com/macros/s/<deploymentId>/exec
```

- 注意: テストデプロイ (`@HEAD` / `/dev`) の URL は外部オリジンから呼べません。必ずバージョン付きデプロイの `/exec` URL を使用してください。
- 注意: 将来スプレッドシートや Gmail などの OAuth スコープを新たに使うコードを追加した場合、`clasp` だけでは権限承認画面が出ません。その場合や初回アクセスで権限エラーが出た場合は、`npm run gas:open` で GAS エディタを開いて一度関数を実行し、権限承認を完了してください。

6. スクリプトプロパティ (`API_TOKEN`) を設定します。
   - `clasp` にはスクリプトプロパティを設定するコマンドがないため、GAS エディタから設定します。

```bash
npm run gas:open
```

   - エディタ左メニューの「プロジェクトの設定」>「スクリプト プロパティ」に `API_TOKEN` を追加し、任意の長いランダム文字列を保存してください。

#### コード変更後の GAS 再デプロイ手順 (重要)

`npm run gas:push` は GAS エディタ上の最新コード (HEAD) を更新するだけで、公開中の `/exec` URL には反映されません。また、引数なしで `create-deployment` / `deploy` を再実行すると **別の `<deploymentId>` が発行されて URL が変わってしまいます**。

本番 URL (`/exec`) を維持したまま更新するには、既存の `<deploymentId>` を指定して更新します。

```bash
# 1. ローカルの変更を GAS (HEAD) へ push
npm run gas:push

# 2. デプロイ一覧から更新対象の deploymentId (@HEAD ではない AKfycb...) を確認
npm run gas:deployments

# 3. 同じ URL (/exec) のまま新しいバージョンを反映
npx clasp update-deployment <deploymentId> --description "Update API"
# (互換コマンド: npx clasp deploy --deploymentId <deploymentId> -d "Update API")
```

#### その他のよく使う `clasp` 管理コマンド

```bash
# デプロイ一覧と deploymentId の確認
npm run gas:deployments

# 作成済みバージョンの一覧確認
npx clasp list-versions

# 不要になった古いデプロイを削除 (誤って新規デプロイを増やした場合など)
npx clasp delete-deployment <deploymentId>

# ローカル編集を監視して自動 push (開発中)
npm run gas:push:watch

# GAS エディタ側で行った変更をローカルへ取得
npm run gas:pull
```

注意: `@google/clasp` v3 では組み込みの TypeScript トランスパイルが廃止されています。将来 TypeScript で GAS を書く場合は、ローカルで JS へビルドしてから `clasp push` する構成にしてください。

### 2. GitHub への push と GitHub Pages の自動公開 (GitHub Actions)

#### 初回セットアップと GitHub への push

1. GitHub (https://github.com/new) で新しいリポジトリを作成します。
   - 初回 push 時の履歴競合を避けるため、GitHub 側での README / `.gitignore` 自動生成はオフにして **空のリポジトリ** を作成してください。
   - 注意: GitHub Free プランで GitHub Pages を利用するには **Public** リポジトリが必要です (Private リポジトリでの GitHub Pages は GitHub Pro 以上が必要です)。

2. ローカルで Git を初期化し、`main` ブランチへ push します。

```bash
# 1. Git リポジトリを初期化 (ブランチ名を main に指定)
git init -b main

# 2. コミット対象を確認 (.clasp.json や node_modules/ が含まれていないこと)
git status

# 3. ファイルをステージングして初回コミット
git add .
git commit -m "Initial commit: GAS PWA template"

# 4. リモートを登録して push (HTTPS の例)
git remote add origin https://github.com/<username>/<repository>.git
git push -u origin main
```

- SSH を使う場合はリモート URL を `git@github.com:<username>/<repository>.git` にしてください。
- 注意 (認証と権限):
  - GitHub はパスワードによる HTTPS push を廃止しているため、HTTPS を使う場合は Personal Access Token (PAT) または GitHub CLI (`gh auth login`) で認証してください。
  - このリポジトリには `.github/workflows/deploy-pages.yml` が含まれます。PAT で push する場合は **Classic PAT なら `workflow` スコープ**、**Fine-grained PAT なら `Workflows: Read and write` 権限** がないと push が拒否されます。

#### GitHub Pages の有効化 (初回のみ)

1. GitHub リポジトリの **Settings** > **Pages** を開きます。
2. **Build and deployment** の **Source** で **GitHub Actions** を選択します (ブランチ直接公開ではなく Actions 方式を選びます)。
3. 初回 push 時はまだ Pages 設定が未有効のため、初回ワークフローが失敗している場合があります。設定変更後、GitHub の **Actions** タブ > **Deploy PWA to GitHub Pages** > **Run workflow** から手動実行して初回公開を完了してください。
4. 完了すると `https://<username>.github.io/<repository>/` で公開されます。
   - デフォルトブランチ名が `main` 以外の場合は、`.github/workflows/deploy-pages.yml` の `branches` と GitHub の `github-pages` Environment 設定を合わせて変更してください。

#### 2 回目以降の更新 push 手順

```bash
# 変更内容の確認
git status

# 変更をコミットして main へ push
git add .
git commit -m "Update PWA"
git push
```

- `docs/` 配下 (または `.github/workflows/deploy-pages.yml`) に変更を含む push を行うと、`.github/workflows/deploy-pages.yml` が自動実行されて GitHub Pages が更新されます。
- `gas/` のみを変更して push した場合は、`paths` フィルタにより不要な Pages デプロイは走りません (GAS 本番への反映は手順 1 の `npm run gas:push` および `npx clasp update-deployment` で行ってください)。

### 3. ローカルでの動作確認 (`npm run dev`)

Service Worker と ES Modules は `file://` では動作しないため、`npm` でローカル開発サーバーを起動して確認します。

```bash
npm run dev
```

ブラウザで `http://127.0.0.1:8080/` を開きます (`127.0.0.1` / `localhost` はセキュアコンテキスト扱いなので Service Worker も動作します)。

- ポートを変えたい場合: `PORT=3000 npm run dev`
- `scripts/dev-server.mjs` は Node.js 標準モジュールのみで実装しているため、`npm install` 前でも起動できます。
- 注意: 同一 LAN のスマホから `HOST=0.0.0.0 npm run dev` で `http://<PCのIP>:8080/` にアクセスすると UI 表示の確認はできますが、非 HTTPS オリジンのため Service Worker や PWA インストール機能は動作しません。スマホ実機での PWA 確認は GitHub Pages の HTTPS URL で行ってください。

### 4. スマートフォンでの動作確認と PWA 化

1. 設定ページ (`https://<username>.github.io/<repository>/settings.html` またはローカル `http://127.0.0.1:8080/settings.html`、トップページ下部の「接続設定」リンクからも開けます) を開きます。
2. GAS の `/exec` URL と `API_TOKEN` を入力し、「GET疎通テスト」および「設定を保存」を実行します。
3. 「ツールへ戻る」からトップページ (`./`) に戻り、「POST疎通テスト (`echo`)」でメッセージを送信して GAS からの JSON 応答が返ることを確認します。
4. スマートフォンでホーム画面に追加します。
   - **Android (Chrome)**: ヘッダの「アプリをインストール」ボタン、またはブラウザメニューの「アプリをインストール」/「ホーム画面に追加」。
   - **iOS (Safari)**: 共有ボタン >「ホーム画面に追加」(iOS Safari はインストールボタン用 API に未対応のため、手動操作が必要です)。

## npm scripts 一覧

| コマンド | 用途 |
| :--- | :--- |
| `npm run dev` / `npm start` | `docs/` をローカル HTTP サーバーで起動 (`http://127.0.0.1:8080/`) |
| `npm run gas:login` | `clasp` で Google アカウントにログイン |
| `npm run gas:push` | `gas/` のファイルを GAS へアップロード (HEAD 更新) |
| `npm run gas:push:watch` | `gas/` の変更を監視して自動 push |
| `npm run gas:pull` | GAS 側の最新コードをローカルへ取得 |
| `npm run gas:deployments` | 現在のデプロイ一覧と `deploymentId` を表示 |
| `npm run gas:open` | 紐付いた GAS プロジェクトをブラウザで開く |

## 別アプリへ転用するときの変更箇所

- **フロントエンド画面**: API 接続設定は `docs/settings.html` / `docs/scripts/settings.js` に分離されているため、トップページの `docs/index.html` と `docs/scripts/app.js` だけを自分のアプリの UI と処理に置き換えれば済みます (`config.js`, `api-client.js`, `pwa.js`, `sw.js`, `settings.html`, `settings.js` はそのまま流用できます)。
- **バックエンド API**: `gas/Code.gs` の `switch (request.action)` にアプリのアクションを追加します。スプレッドシートや `PropertiesService` へ書き込む場合は `LockService.getScriptLock()` で排他制御してください。
- **アプリ名・アイコン**: `docs/manifest.webmanifest`、`docs/index.html`、`docs/icons/*.png` を差し替えます。
- **キャッシュの更新**: `docs/` のアセット構成やコードを更新した際は、`docs/sw.js` の `CACHE_VERSION` (および必要なら `PRECACHE_URLS`) を更新してください。
- **複数ユーザー向けの本格的な認証**: 共有トークンは個人・身内向けです。複数ユーザーごとに認可したい場合は、Google Identity Services (https://developers.google.com/identity/gsi/web/guides/overview) で取得した ID トークン (JWT) を POST ボディで GAS に送り、検証する方式へ置き換えてください。
