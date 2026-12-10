# Target-One サービスサイト

EJS・SCSS・TypeScript・JSONを `src/` で管理し、公開用の静的ファイルを `dist/` に生成します。元の39ページに補完ページを加えた既存の全59ページを維持しています。URL一覧は [PAGE-LIST.md](PAGE-LIST.md) を参照してください。

## 開発方法

Node.js 22.12以降の22系、または24以降を使用します。現行の開発・ビルドにPythonは不要です。

```sh
npm install
npm run dev
```

通常の確認URLは http://127.0.0.1:5173/ です。ポートが使用中の場合はViteが表示するURLを開いてください。ロックファイルに合わせて環境を再現する場合は `npm ci` を使います。

EJS・SCSS・TypeScript・JSONを変更するとページを再読み込みします。共通パーツやJSONの編集も反映されます。フォームの実送信は従来どおり停止中で、開発サーバーはPHPを実行しません。

| コマンド                     | 内容                                                 |
| ---------------------------- | ---------------------------------------------------- |
| `npm run dev`                | EJSをレンダリングするVite開発サーバー                |
| `npm test`                   | ベースパスとJSON-LDの回帰テスト                      |
| `npm run typecheck`          | アプリとVite設定のTypeScript型チェック               |
| `npm run build`              | 型チェックとGitHub Pages向けの静的ファイル生成・検査 |
| `npm run preview`            | Pages向けビルドを `/Target-One/` で確認              |
| `npm run build:production`   | 本番サーバーの `/` 向けに生成・検査                  |
| `npm run preview:production` | 本番向けビルドを `/` で確認                          |
| `npm run check`              | ビルド済みのPages向け出力を再検査                    |
| `npm run format`             | Prettier対応ファイルを整形                           |

`preview` はビルド済みファイルの確認用です。ソース変更時の自動反映には `dev` を使用します。ビルド対象とプレビューのベースパスを一致させてください。

## ディレクトリ構成

```text
Target-One/
├── src/
│   ├── pages/                   # URLに対応する全59ページのindex.ejs
│   │   ├── index.ejs
│   │   ├── _style.scss           # TOPのスタイル
│   │   ├── _contact.scss         # TOPフォームのスタイル
│   │   ├── guide/index.ejs
│   │   ├── service/{index.ejs,_style.scss}
│   │   ├── features/{url,area,delivery,analytics,creative}/{index.ejs,_style.scss}
│   │   └── ...
│   ├── layouts/default.ejs      # html・head・body・mainの共通構造
│   ├── components/              # head、header、footer、breadcrumb、cta、formなど
│   ├── assets/
│   │   ├── scss/
│   │   │   ├── foundation/      # 変数、reset、base、typography、mixin
│   │   │   ├── layout/          # サイトの枠組み・ヘッダー・フッター
│   │   │   ├── components/      # 共通UI、アニメーション、ガイド共通要素
│   │   │   └── main.scss        # ページの指定順でレイヤーを出力
│   │   ├── ts/
│   │   │   ├── components/      # header、footer、filter、form、animationなど
│   │   │   ├── pages/top.ts     # TOPのフォーム画面切替
│   │   │   ├── types.d.ts
│   │   │   └── main.ts          # 共通・ページ処理の初期化
│   │   └── images/              # 元の画像とURL階層を維持
│   ├── data/
│   │   ├── site.json           # サイト・会社・公開済み共通設定
│   │   ├── pages.json          # URL、SEO情報、レイアウト設定、CSSレイヤー
│   │   ├── navigation.json     # ヘッダー・フッター・共通リンク
│   │   └── holidays.json       # 従来の2026〜2030年の祝日データ
│   ├── static/                 # robots.txt、404.html、.nojekyll
│   ├── tools/                  # 生成物検査・テンプレート回帰テスト
│   ├── server/api/             # 保持したPHP API。静的公開対象外
│   ├── reference/              # 既存参考資料と旧納品ZIP。公開対象外
│   └── legacy-delivery.zip     # 旧生成処理・旧WP版・移行前ソースの保全用
├── dist/                       # 生成物。Git管理・直接編集の対象外
├── .github/workflows/deploy.yml
├── build.mjs
├── vite.config.ts
├── tsconfig.json
├── package.json
├── package-lock.json
├── .env.example
└── README.md
```

ローカルフォントは元々なく、既存のGoogle Fonts配信を継続しています。faviconも既存の `/assets/images/favicon.svg` を使用します。そのため空の `fonts/` や新しいfaviconは追加していません。将来 `src/assets/fonts/` を追加すると、ビルド時に同じ階層へコピーします。

## EJS・共通パーツ

各 `src/pages/**/index.ejs` は `main` 内のページ固有コンテンツを持ちます。`default.ejs` が共通の枠組みを適用します。ページごとのbodyクラス・main属性・SEO情報・表示条件は `pages.json` にあります。

```ejs
<%- include('/components/breadcrumb', { breadcrumb: page.breadcrumb }) %>
<%- include('/components/service-links') %>
<%- include('/components/cta') %>
<%- include('/components/form', { kind: 'request' }) %>
```

ヘッダーと固定CTAのリンク先は、TOPでは既存の `#contact`、下層では `/contact/` を維持しています。フッターとナビゲーションはJSONからHTMLとして生成するため、JavaScriptが無効でもリンクを辿れます。

共通化したものはhead、ヘッダー、フッター、パンくず、標準の相談CTA、サービス案内カード、固定CTA、確認モーダル、ローダー、フォームです。フォームは `top`・`request`・`contact` の3種類を明示的に分け、TOP固有の入力・確認・完了画面と、下層の確認ダイアログの仕様を維持しています。独自の文言・構造を持つ料金・FAQなどの案内はページ側に残しています。

## SCSS

`main.scss` が `@use`・`@forward` と `sass:meta` によるモジュール読み込みを管理します。`foundation/_variables.scss` に既存の色・書体サイズ・行間・ウェイト・文字間隔・余白・ブレークポイント・幅をまとめています。

既存のCSSには、TOP用クラスを下層でも使用する箇所や、後半のレスポンシブ指定・上書きがあります。全ページに全スタイルを適用すると表示が変わるため、`pages.json` の `styles` を元の読み込み順のまま保持し、同じ組み合わせのページでは1つのCSSを共有します。現在は9種類です。

```json
"styles": ["style", "top", "pages", "top-motion", "sub-components", "typography"]
```

既存ページのレイヤー順は変更しないでください。共通UIは `components/`、枠組みは `layout/`、ページ固有のルールは対応する `src/pages/` 内の `_style.scss` へ追記します。新しいレイヤーが必要な場合のみ `main.scss` の対応表に追加し、該当ページの `styles` に指定します。既存レイヤーで対応できるページ追加では、共通設定の変更は不要です。

SCSSの `#{'...'}` は、半透明色の丸めや `calc()` の簡略化を避け、元の色・計算式を保持するための指定です。`layout/_site.scss` と `components/_shared.scss` のmixin分割も、元のカスケード順を維持するために使用しています。

ページ固有のSCSSはEJSと同じディレクトリへ置きます。たとえば `/features/area/` は `src/pages/features/area/index.ejs` と `src/pages/features/area/_style.scss` を編集します。TOPは `src/pages/_style.scss`、TOP内のフォームは `src/pages/_contact.scss` です。ガイドの文字組みなど複数ページで使うスタイルは `src/assets/scss/components/` に残しています。

親要素、子要素、`:hover`・`::before`などは関連するブロックへネストし、基本は3段程度に抑えます。既存の優先順位と出力順を保つため、同じ親セレクターでも離れた上書き箇所は別ブロックとして残しています。新しいページ専用SCSSを読み込む場合は、`main.scss` の対応表から `../../pages/ページのパス/style` を参照し、ページデータの `styles` に追加します。

`npm run format` はEJS・SCSS・TypeScript・JSON・PHP・SVG・HTML・設定・Markdownなどの編集用ソースを整形します。EJSには `prettier-plugin-ejs` を使用しています。インライン要素の間隔を保つため、空白を抑制するEJSタグを使用する箇所があります。生成物の `dist/`、依存パッケージ、参考資料・保全アーカイブ・バイナリは対象外です。`npm run format:check` で整形状態を確認できます。

## TypeScript・データ

`main.ts` から設定・ヘッダー・フッター・絞り込み・フォーム・計測・TOPフォーム・アニメーションの順に初期化します。存在しない機能のDOMでは処理を行いません。FAQは従来のHTML `details` を使用し、未使用のスライダーなどは追加していません。

共通の設定は `site.json`、ナビゲーションは `navigation.json` を編集します。`pages.json` はURLをキーとして、title・description・canonical・OGP・既存のmeta・JSON-LD・パンくずを保持します。未設定のSEO情報は推測で補完しません。生成後のHTMLでは公開環境の `SITE_URL` に合わせて既存のサイトURLを置き換えます。

`site.json` のruntime設定と祝日はブラウザーでも使います。ここに認証情報やサーバーの秘密情報を書かないでください。公開用ビルドはページHTML・変換済みCSS/JS・画像/フォント・staticだけを出力し、開発用JSONやPHP・参考資料・アーカイブを含めません。

## 新規ページの追加

1. 表示を流用したい既存ページの `index.ejs` を、目的のURL階層にコピーします。例：`/example/` は `src/pages/example/index.ejs` です。
2. `src/data/pages.json` の対応する既存設定をコピーし、キーと `url` を `/example/` にします。
3. 実際の内容に合わせ、title・description・canonical・OGP・パンくず・JSON-LD・bodyクラス・main属性を更新します。情報がないJSON-LDは空配列にし、仮の事実を作らないでください。
4. ページ固有の本文を編集します。共通案内・フォームはincludeを使用します。
5. 導線を追加する場合は `navigation.json` や関連ページのリンクを編集します。
6. `npm run build` でページ設定とファイルの対応、リンク、画像、アンカー、meta、JSON-LDを確認します。

`index.ejs` は再帰的に探索され、`dist/example/index.html` とサイトマップへ自動追加されます。59ページ分のエントリーをVite設定に列挙する必要はありません。サンクスページは既存どおりサイトマップから除外します。

## GitHub Pagesへの公開

公開先は https://akinai-user.github.io/Target-One/ です。

```sh
npm run build
npm run preview
```

確認URLは http://127.0.0.1:4173/Target-One/ です。GitHubのPages設定ではSourceをGitHub Actionsにします。既存どおり `main` へのpush時に `deploy.yml` が `npm ci`・型チェック・ビルド・生成物検査を行い、`dist/` だけをアップロードします。ActionsではPagesが返すベースパスと公開URLを渡すため、リポジトリ階層やカスタムドメインにも対応できます。

今回の作業ではコミット・push・実際のデプロイを行っていません。

## 本番サーバーへの公開・ベースパス

### FileZillaでステージングへアップロード

```sh
npm run build:staging
npm run preview:staging
```

`upload-staging/` にステージング専用の公開ファイルを生成します。確認URLは http://127.0.0.1:4173/ です。FileZillaでは **`upload-staging/` の中身すべて**をステージングの公開ルートへアップロードしてください。フォルダー自体をアップロードする必要はありません。編集後は再び `npm run build:staging` を実行してからアップロードします。

公開対象は `src/data/staging.json` の20ページ（`/`、`/guide/`、`/service/`、`/features/url/`、`/features/area/`、`/features/delivery/`、`/features/analytics/`、`/features/creative/`、`/comparison/`、`/comparison/listing/`、`/comparison/remarketing/`、`/comparison/sns/`、`/how-to-choose/`、`/industry/`、`/industry/dental/`、`/industry/gym/`、`/industry/salon/`、`/industry/restaurant/`、`/industry/real-estate/`、`/industry/school/`）です。公開範囲を増やす場合はこの一覧にURLを追加します。必要なCSS・JSと共通画像を含め、未公開HTMLは生成しません。ヘッダー・フッター・本文のリンクはローカルと同じ状態を維持し、未公開ページへのリンクもクリックできます。フォームはテスト宛先への送信設定を含みます。PHP対応サーバーへ配置して確認してください。静的プレビューに限定する場合は `SITE_FORM_ENABLED=false` を指定します。詳細は [フォームの設定](src/server/README.md) を参照してください。

**サーバーにすでに置いた未公開ページのHTMLは、アップロードだけでは消えません。** 残っている場合は対象外のHTMLを別途削除してください。通常の静的配信では存在しないページは404になります。サーバーに全URLをトップページへ転送する設定がある場合は、その設定の調整が必要です。Apache用の `.htaccess`（`ErrorDocument 404 /404.html`。サブディレクトリ指定時はそのパス）を生成します。隠しファイルを含めてアップロードしてください。Apache以外ではサーバー側で `404.html` をエラーページに指定してください。`preview:staging` でも存在しないURLにHTTP 404で同じ画面を表示します。

ステージングがサブディレクトリにある場合は、配置先に合わせて生成します（下記URLは例）。

```sh
npm run build:staging -- --base /preview/ --site-url https://staging.example.com/preview/
npm run preview:staging -- --base /preview/
```

GitHub Pages向けの `npm run build` は従来どおり全ページを `dist/` へ生成します。`upload-staging/` は生成物のためGit管理対象外です。

```sh
npm run build:production
npm run preview:production
```

確認URLは http://127.0.0.1:4173/ です。ビルドした `dist/` の中身を本番の公開ルートへ配置します。標準のcanonical・OGP・JSON-LD・サイトマップのURLは既存の `https://target-one.net/` を使用します。

任意のサブディレクトリに出す場合は、ベースパスと絶対URLを揃えて指定します。

```sh
npm run build -- --mode production --base /campaign/ --site-url https://example.com/campaign/
npm run preview -- --base /campaign/
```

同じ設定は環境変数 `SITE_BASE_PATH` と `SITE_URL` でも渡せます。`.env.example` に設定例があります。開発中も同じベースパスで確認する場合は `SITE_BASE_PATH=/campaign/ npm run dev` を使用します。HTMLの内部リンク・画像・CSS・JS・favicon・PHPのaction、CSS内の相対画像パス、JS内のAPI/サンクスページURLを同じ基準で解決します。

GitHub PagesではPHPが動かないため、Pages用ビルドは送信を無効にし、PHPを含めません。ステージング・本番ビルドには新規フォームのAPIを含め、初期状態では管理者通知・自動返信を `outsourcing_member01@axisinnovation.jp` に集約します。資料URL、スプレッドシート連携、設置方法・本番切り替えは [フォームの設定](src/server/README.md) を参照してください。メール到達と実シートへの記録は設置先での確認が必要です。

TOPの相談フォームは、第1・第2希望が必須、第3希望が任意です。日付は日本時間で本日から3営業日以降の平日だけをカレンダーで選択でき、時間は10:00〜19:00の1時間枠（9枠）から選択します。同じ日付・時間帯の重複は選択時と送信先PHPで防ぎます。祝日データは `src/data/holidays.json` と `src/server/api/holidays.json` の2026〜2030年分を使い、TOPではその範囲内の日付に限定しています。祝日を更新する際は両方を揃えてください。PHPの時間帯リストは `src/server/api/consultation-times.php` で管理します。

## 移行内容と検証

- ルートに分散していた59ページのHTMLを `src/pages/` のEJSへ移行。
- `assets/scss`・`assets/ts`・画像を `src/assets/` へ移行し、共通レイヤー・機能単位で整理。
- 旧Python中心の生成処理をNode.jsの `build.mjs` とViteへ移行。
- `pages.yml` を `deploy.yml` に整理し、公開生成物を `dist/` に限定。
- EJSのサーバー側変換に `ejs`、EJS整形に `prettier-plugin-ejs` を追加。既存のVite・Sass・TypeScript・Prettierを継続使用。
- 元のHTML本文・画像属性・主要meta、全9組のスタイルのルール・値・順序を移行前と照合。
- 全59ページのPC/SP表示、JavaScript/アセット取得エラー、内部リンク・アンカー・JSON-LD、Pages/本番ビルドを検査。

旧Pythonスクリプト・旧コンテンツ入力・WordPress版・前回作業の未コミット状態を含む移行前ソースは `src/legacy-delivery.zip` に保全しています。旧納品ZIPは `src/reference/` にあります。これらは現行の編集元や公開物ではなく、旧版の復元・参照用です。旧WordPress版の生成処理は現行のnpmコマンドには接続していません。

画像・フォントの読み込みやアニメーション、ブラウザーの合成処理はスクリーンショットの描画差を生むため、画像比較に加えてHTMLとCSSの内容・要素寸法・実際の操作を照合しています。
