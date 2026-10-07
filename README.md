# DDCI コーポレートサイト

HTML・CSS・JavaScriptによる静的サイトです。承認済みのロゴ、アニメーション、Mission・Vision・Value、社名の由来を含みます。

## ファイル
- `public/`: 配信するページ、画像、CSS、JavaScript
- `wrangler.jsonc`: Cloudflare Workersの配信設定

## Cloudflareで公開
1. Workers & PagesからGitHubリポジトリ `kazuma-ddci/ddci-website` を接続。
2. ブランチ: `main`、プロジェクト名: `ddci-website`。
3. ビルドコマンド: 空欄（ビルド不要）。
4. デプロイコマンド: `npx wrangler deploy`。
5. ルートディレクトリ: リポジトリのルート。
6. 発行されたworkers.dev URLでトップ・理念・プライバシーページを確認。

## ローカル確認
`python3 -m http.server 8080 --directory public`

## 本番ドメインへの移行前
- 現在は確認用のため各ページにnoindex,nofollowを残しています。独自ドメイン公開時に外し、canonicalとsitemapを設定してください。noindexはアクセス制限ではありません。
- お問い合わせはメールアプリを開く方式です。サーバーから直接メール送信する機能はありません。
- 既存のDNS（MX/TXTを含むメール設定）を確認してからドメインを接続。
- 表示・リンク・メールを確認してからStudioを解約。
- APIキーやパスワードはリポジトリに保存しないでください。

Cloudflareの標準HTML処理により、philosophy.htmlは/philosophy、privacy.htmlは/privacyへ正規化されます。
