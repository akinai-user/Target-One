# Target-One サービスサイト

## GitHub Pages公開

- 公開URL：https://akinai-user.github.io/Target-One/
- `main` へのプッシュで `.github/workflows/pages.yml` が現在の全59ページを自動公開します。
- GitHubのリポジトリ設定で、PagesのSourceは「GitHub Actions」を使用します。
- `develop` で修正・確認し、`main` へのマージ後にGitHub Pagesへ公開します。
- `Target-One-preview` への配置・同期は行いません。

`python3 scripts/build_github_pages.py --output dist` で公開ファイルを書き出せます。
`/Target-One/` に合わせて内部リンク・画像・CSS・JS・サイトマップのURLを変換します。
公開ファイルには静的HTML・アセットのみを含め、PHP・参考資料・WordPress版・納品ZIPは含めません。
リポジトリ自体は公開のため、これらのソースとGit履歴はGitHub上で閲覧できます。
GitHub PagesではPHPが動かないため、問い合わせ・資料請求フォームは送信停止のままです。

共有Excelの39ページをベースに作成した、HTML・CSS・JavaScript中心のサイトです。TOPはこのフォルダ直下の `index.html`、下層ページは各ディレクトリの `index.html` です。お問い合わせはA案を採用しています。

事例詳細6業種・コラム詳細・用語詳細・コラムカテゴリ4ページ・サンクスページを補完し、静的版は全59ページです。ページ一覧は `PAGE-LIST.md` をご覧ください。

## 確認方法

このフォルダで以下を実行し、 http://localhost:8080/ をブラウザーで開いてください。

```sh
python3 -m http.server 8080
```

ルート相対URLを採用しているため、HTMLファイルの直接ダブルクリックではなく、HTTPサーバー経由で確認します。Nodeやnpmのインストール、ビルドは不要です。

## 納品ファイル

- `target-one-static.zip`：Xサーバーの公開ルートに配置する静的版。API以外はHTML/CSS/JSです。
- `target-one-wordpress-theme.zip`：社内で記事・事例を更新するためのWordPressテーマ。
- `content/pages.json`：元ワイヤーのページ別コンテンツ。見出し・説明文・各セクションの編集元。
- `scripts/build.py`：静的HTMLとサイトマップの再生成スクリプト（Python標準ライブラリのみ）。

## 静的版をXサーバーに配置する

1. `target-one-static.zip` を展開し、中身を `target-one.net` の `public_html` に配置します。既存サイトがある場合はバックアップを取り、検証用環境で先にご確認ください。
2. 常時SSLを有効にします。canonical・OGP・サイトマップは `https://target-one.net/` を前提にしています。
3. `api/config.php` の `recipient` と `from` に、利用するメールアドレスを設定します。`from` はXサーバーで送信可能な自社ドメインのメールアドレスをご指定ください。
4. 受付開始時にPHP側の `enabled` と `assets/js/config.js` の `formEnabled` を、両方 `true` に変更します。
5. テスト送信し、担当者宛のメール到達を確認します。資料請求も担当者への通知で、PDFの自動送付は行いません。

フォームはHTML標準の入力チェック、確認ダイアログ、PHPでの再検証、CSRFトークン、セッション内の送信間隔制限、ハニーポットを実装しています。送信成功時のみサンクスページへ進みます。初期状態は受付停止で、確認画面までは操作可能です。reCAPTCHAは未接続です。

希望日は日本時間で3営業日以降、土日祝を除く日を選択できます。祝日データは2026〜2030年分です。祝日法改正や2031年以降に合わせて `api/holidays.json` と `assets/js/config.js` の配列を更新してください。

## WordPressで社内更新する場合

静的版とWordPress版は、同じ公開ルートに重ねず、どちらかを選んで使用します。WordPress版でもHTML/CSS/JSのデザインを利用します。

1. Xサーバー上のドメイン直下にWordPressを用意します。まずは検索エンジンへの表示を抑止した検証環境で作業してください。
2. 管理画面の「外観 → テーマ → 新規追加 → テーマのアップロード」から `target-one-wordpress-theme.zip` をアップロードして有効化します。PHP 8.0以上を使用してください。
3. 初回の有効化時に、ワイヤーに対応する固定ページ・サンプル事例・サンプルコラムを読み込みます。既存の同一URLページは上書きしません。テーマはドメイン直下での運用を前提とします。
4. 管理画面の「コラム」「導入事例」から新規追加・更新できます。タイトル・本文・抜粋・アイキャッチ・カテゴリ（事例は業種）・著者・SEOタイトル・descriptionを設定できます。新規記事はWordPressの標準エディタで編集できます。
5. 初期の固定ページとサンプル詳細は、ワイヤーの構成を保つ「カスタムHTML」ブロックです。本文HTMLを編集できます。公開前に仮文言・サンプルデータを差し替えてください。
6. 公開ルートに静的版の `api` ディレクトリを配置し、送信設定を行います。テーマ内 `assets/js/config.js` も設定してください。
7. 投稿更新時のXMLサイトマップはWordPress標準の `/wp-sitemap.xml` を使用します。静的版の `sitemap.xml` を併用する必要はありません。

WordPress版はテーマ内でOrganization・Article・BreadcrumbList・FAQPageの構造化データを生成します。SEOプラグインを追加する場合は、canonical・OGP・構造化データが二重出力されないよう出力設定を調整してください。

## 計測・Search Console

- `assets/js/config.js` の `gtmId` に実際のGTMコンテナIDを設定します。GTMを使わない場合は `ga4Id` を設定できます。両方設定した場合はGTMのみを読み込み、二重計測を避けます。
- 問い合わせ成功時は、個人情報を含めず `lead_complete` イベントと `lead_type` をdataLayerに送ります。GTM側のタグ・コンバージョン定義は実アカウントで設定してください。
- Search ConsoleはDNS認証またはHTMLメタ認証で所有権を確認してください。静的版では `content/site-config.json` の `searchConsoleVerification` に確認コード（content値）を入れて `python3 scripts/build.py` を実行します。WordPress版は「外観 → カスタマイズ → Target-One設定」に設定欄があります。
- GA4/GTM・Search ConsoleのIDやアカウント情報は未共有のため、実アカウントへの接続は未実施です。

## コンテンツの更新と再生成

```sh
python3 scripts/build.py
python3 scripts/check.py
```

`content/pages.json` を編集すると、title・description・h1・本文・表・FAQを再生成できます。コラム／事例を日常的に管理画面から更新する場合は、WordPress版を選んでください。

共通スタイルは `assets/css/style.css`、共通操作は `assets/js/main.js` です。 下層ページの共通デザインは `assets/css/pages.css`、共通アニメーションは `assets/css/top-motion.css` と `assets/js/top-motion.js` です。`/guide/` の本文は `content/guide-main.html`、ヒーローの文言・改行は `content/guide-hero.json`、固有スタイルは `assets/css/guide.css` で管理します。ヒーロー・サービス案内・無料相談は `scripts/components.py` と `assets/css/sub-components.css` に共通化し、guide本文の `component:*` マーカーも同じ部品で置き換えます。サービス紹介 `/service/` の本文は `content/service-main.html`、固有レイアウトは `assets/css/service.css` で管理し、カード・FAQ・文字組みは `guide.css` を共有します。URL指定 `/features/url/` の本文は `content/feature-url-main.html`、ヒーローは `content/feature-url-hero.json`、表・背景の固有スタイルは `assets/css/feature-url.css` で管理します。ボタン・リンク・濃紺の背景はTOPの共通クラスを使用します。ソース編集後の再梱包は `python3 scripts/package_delivery.py` で行えます。静的HTMLに直接加えた修正は、再生成時に上書きされるため、継続編集はJSONと生成スクリプト側へ反映してください。

`/features/area/` の本文は `content/feature-area-main.html`、ヒーローの文言・改行は `content/feature-area-hero.json`、エリア指定表・背景装飾の固有スタイルは `assets/css/feature-area.css` で管理します。文字組みは `guide.css`、ヒーローと下部の案内は `/guide/` と同じ共通パーツを使用します。

`/features/delivery/` の本文は `content/feature-delivery-main.html`、ヒーローは `content/feature-delivery-hero.json`、配信面カードと広告形式表は `assets/css/feature-delivery.css` で管理します。端末図版は支給された透過PNGを配置した `assets/images/features/delivery/` を使用し、文字組みと共通パーツは `/guide/` と共有します。

`/features/analytics/` の本文は `content/feature-analytics-main.html`、ヒーローは `content/feature-analytics-hero.json`、指標表・説明帯・ダッシュボード紹介は `assets/css/feature-analytics.css` で管理します。文字組み・ヒーロー・下部の案内は `/guide/` と共有し、ダッシュボード図版は支給デザインから切り出した `assets/images/features/analytics/dashboard.png` を使用します。

`/features/creative/` の本文は `content/feature-creative-main.html`、ヒーローは `content/feature-creative-hero.json`、料金表・制作フロー・制作事例の固有スタイルは `assets/css/feature-creative.css` で管理します。共通パーツ・文字組み・フォントは `/guide/` と共有します。制作フローの4点のアイコンは支給デザインから切り出し、背景を透過した `assets/images/features/creative/` のPNGを使用します。制作事例は支給デザインと同じ仮掲載欄を保持しています。

TOPの申し込みフォームは `content/top-contact.html`、専用スタイルは `assets/css/top-contact.css`、入力・確認・完了の画面切替は `assets/js/top-contact.js` で管理します。`python3 scripts/build.py` は完成済みTOPを保持しつつ、このフォーム部分を更新します。第1・第2希望が必須、第3希望が任意です。時間は00:00〜23:59を1分単位で指定でき、各項目のエラーと日時の重複を検証します。確認から入力へ戻っても内容を保持し、送信成功時は同じページ内で完了表示へ切り替えます。TOP用の `form_layout=consultation-v2` をAPIでも検証し、運営者への通知後に受付メールを返します。受付メールの送信失敗時には完了画面でその旨を案内します。実送信は従来の設定で停止中です。`?contact-preview=confirm#contact` と `?contact-preview=complete#contact` で、サンプル内容の確認画面・完了表示を直接確認できます。このプレビューでは設定にかかわらず実送信・メール配信・コンバージョン計測は行いません。Excel内のスプレッドシート連携・reCAPTCHA v3は、この画面デザイン対応には含めていません。

## 確認済み・未確認事項

- 59ページについて、内部リンク・画像・CSS/JS参照・ページ内アンカー・h1が1つであること・title/description・JSON-LD構文を検査済み。
- JavaScriptとPHPの構文を確認済み。受付停止時のPHP応答を確認済み。
- ブラウザー接続が利用できず、Chromeへのコンピューター操作も許可されなかったため、実ブラウザーでのPC/SP表示・操作検証、Core Web Vitals測定は未実施。
- WordPressは未設置のため、テーマの有効化・記事更新・実メール到達は未検証。
- ロゴの原本・営業資料PDFはZIPに含まれていませんでした。ロゴはテキスト組み、画面・表紙・地図・メンバー素材は共有されたイメージ画像を使用しています。
- 実績数値・事例・記事・会社情報・規約の仮表記は原資料に沿って保持しています。追加した事例もサンプルです。利用規約の確定本文、実在する事例、制作事例、PDFの実データは公開前に差し替える必要があります。
- 本文や料金表・比較表はHTMLで記載し、スライド画像で置き換えていません。素材はWebP化・遅延読み込み、動きを減らす設定にも対応しています。

参考サイトは構成の確認のみに使用し、デザイン・文章は流用していません。

## 共通アニメーション

`assets/js/top-motion.js` と `assets/css/top-motion.css` で、スクロール時の表示、数値のカウントアップ、カード・ボタンのホバー、FAQを開いたときの表示を管理します。サービス・機能ページの表やカード、ダッシュボード紹介にも同じ動きを適用します。構造やコンテンツの順序は変更しません。入れ子の要素が二重にフェードしないようにし、`prefers-reduced-motion: reduce` では動きを抑えます。TOPのグラデーション数字は書体変更による右端の欠けを防ぐため、数字とカウンターの描画領域に余白を持たせています。

## 全ページ共通のフォント

`assets/css/typography.css` に書体の役割をまとめています。TOPと下層ページ全59ページで読み込みます。

| 役割           | 書体                | 適用箇所                                         |
| -------------- | ------------------- | ------------------------------------------------ |
| 日本語の見出し | Zen Kaku Gothic New | h1〜h6、表の見出し、ナビゲーション、ボタン       |
| 日本語の本文   | Noto Sans JP        | 説明文、フォーム、補足文                         |
| 英語           | Outfit              | 英語ラベル、和文中の英字、FAQのQ                 |
| 数字           | Barlow              | 本文中の数字、料金、実績、ステップ番号、電話番号 |

英字は日本語書体より先に指定したOutfitで表示し、数字は `unicode-range` で数字・数値用の記号に限定した `Target One Numbers`（Barlowのサブセット）で表示します。文章の分割やJavaScriptによる置換は行いません。表・実績・数値入力では等幅数字を指定しています。フォントはGoogle Fontsから `font-display: swap` で読み込み、未取得時は代替書体を表示します。配信設定は `scripts/page_design.py` の `FONT_HEAD` とTOPのhead、数字用の配信URLは `typography.css` で管理します。

## Prettierによる整形

PHP・XML用プラグインを含めて設定済みです。

```sh
npm ci
npm run format
npm run format:check
```

静的ページを再生成した場合も `npm run format` を実行してください。画像・ZIP・Excelなどのバイナリ、Prettier非対応のPython・プレーンテキストは整形対象外です。
