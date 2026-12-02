# 公開手順書（人間向）— 本番反映は未実施
1. 事前: `docs/LEGAL.md` の【要人間確認】を確認、LICENSEを確定
2. 静的ファイル一式: `npm ci && npm run build` → `dist/` をそのまま任意の静的ホスティングへ（`base: './'` のためサブディレクトリでも可）
3. ZIP化（英数字名）: `cd dist && zip -r ../invoice-maker-dist.zip .`
4. GitHub Pages: 1リポジトリにつきPagesは1サイトのみ。本リポジトリは `income-wall-simulator` 用のワークフローが既にあるため、`invoice-maker` を公開する場合は別リポジトリへ切り出すか、ホスティングを分けること（Cloudflare Pages: build=`npm run build`, output=`dist`, root=`projects/invoice-maker`）
5. 有効化・public化・ドメイン・決済の接続はすべて人間が判断して実施
