# DDCI コーポレートサイト

Cloudflare Workers の静的アセット配信と、お問い合わせフォームの送信処理を組み合わせたサイトです。

## 構成

- `public/`: ページ、画像、CSS、JavaScript
- `public/homepage.css` / `public/homepage.js`: 確定デザインのトップページ。人物・支援内容・「あなたの声」のアニメーションは自動で繰り返し、画面外やタブ非表示時は休止します。動きを減らす端末設定にも対応しています。
- `public/contact.js` / `public/contact.css`: トップページ内の問い合わせフォーム。デザイン用のスクリプトと分離し、実際の送信結果だけを表示します。
- `public/style.css`: 理念・プライバシーポリシーなど下層ページの共通スタイル
- `src/worker.js`: `/api/contact-config` と `/api/contact`。その他は静的アセットへ委譲
- `wrangler.jsonc`: 配信設定、送信先、メール送信・レート制限のバインディング
- `tests/`: フォームとサーバーの自動テスト。外部へのメール送信は行いません

## お問い合わせの動作

フォーム送信後、サーバーが入力内容と Turnstile の確認結果を検証し、`contact@ddci-inc.co.jp` だけに通知します。送信処理の受付が成功した後に画面へ完了を表示します。これは受信箱への配達を保証する表示ではないため、公開前に実配達を確認してください。

通知メールの返信先には相談者のメールアドレスを設定します。相談者への自動返信はありません。エラー時は入力内容を保持し、再試行には新しい Turnstile トークンが必要です。同一 IP からの送信試行は Cloudflare のレート制限で 1 分あたり 5 件に制限します（各 Cloudflare 拠点での概算制限）。本文とメールアドレスはアプリのログに出力しません。

## 設定済みの環境

受信箱、送信用サブドメイン、Turnstile ウィジェットは作成済みです。サイトキーは設定済み、秘密キーは Cloudflare の `TURNSTILE_SECRET` に保存済みです。contact の宛先認証も完了しています。確認用 URL `https://contact-ddci-website.kazuma-shiozawa0816.workers.dev/#contact` から実際にフォームを送信し、利用者が `contact@ddci-inc.co.jp` への到着を確認済みです。必要な設定が欠けている場合は送信を受け付けません。

1. さくらのメールで受信箱 `contact@ddci-inc.co.jp` を作成し、ログインと受信を確認。
2. Cloudflare Email Routing の宛先として同アドレスを登録し、確認メールから認証。
3. 送信用の `forms.ddci-inc.co.jp` サブドメインに Email Routing を設定済み（ready）。同サブドメインの MX 3 件と SPF 1 件に加え、Cloudflare が `cf2024-1._domainkey.ddci-inc.co.jp` に専用の DKIM TXT を自動追加しました。既存レコードの変更・削除はありません。**`ddci-inc.co.jp` 本体の MX/SPF とさくらの DKIM は維持すること**。本体の受信は `ddci-mail.sakura.ne.jp` を使用。
4. Turnstile は Invisible（非表示）モードを使用。ロゴや確認枠を出さずに自動確認を行い、`privacy.html` で Turnstile Privacy Addendum を案内。許可ホストは `ddci-inc.co.jp`、`ddci-website.kazuma-shiozawa0816.workers.dev`、確認用の `contact-ddci-website.kazuma-shiozawa0816.workers.dev`。サイトキーを `wrangler.jsonc` の `TURNSTILE_SITE_KEY` に設定。
5. 秘密キーを `npx wrangler secret put TURNSTILE_SECRET` で登録。秘密キーやパスワードをファイル・GitHub・チャットに記載しない。
6. DNS/Cloudflare 変更内容とテスト送信先の承認を得た上で公開し、`contact@ddci-inc.co.jp` への実配達、相談者への返信先、PC/スマートフォンの画面を確認。

Cloudflare の[確認済み宛先への送信](https://developers.cloudflare.com/email-service/platform/pricing/)は無料枠を使用します。不特定宛先への送信・有料プランの有効化は、この構成には含みません。

## 確認と公開

```sh
npm ci
npm test
npx wrangler deploy --dry-run
npx wrangler dev
```

`npm test` は成功・失敗、入力検証、サイト外からの要求、不正な Turnstile 結果、レート制限、二重送信、入力保持に加え、トップページとの共存、アニメーションの繰り返し、メニューと支援例の切り替え、ブラウザーの戻る操作からの再開を確認します。ローカル開発でメールサービスを模擬する場合でも、本番での宛先認証と実配達確認は別途必要です。

公開コマンドは `npx wrangler deploy`。対象 Worker は `ddci-website` です。GitHub 連携元は `kazuma-ddci/ddci-website` の `main`。このコピーだけを公開して終わらせず、公開と対応するソースをリポジトリにも反映して、自動公開による巻き戻りを防いでください。

`philosophy.html` と `privacy.html` は Cloudflare の標準 HTML 処理で `/philosophy` と `/privacy` に正規化されます。`workers.dev` は `_headers` により検索対象外です。
