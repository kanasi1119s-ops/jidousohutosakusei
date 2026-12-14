# 公開手順書（人間が実施）
1. 公開判断（リポジトリ public 化・または非公開のまま静的ホスティング）
2. 静的ホスティング: `npm ci && npm run build` で `dist/` を生成。`base: './'` のためサブディレクトリ配置可。
   - GitHub Pages: 本リポジトリの `.github/workflows/deploy-pages.yml` は income-wall-simulator 用。複数サイト対応にする場合は `dist` を統合するか別ワークフローを追加（有効化は人間）。
   - Cloudflare Pages 等: ビルドコマンド `npm run build`、出力 `dist`、ルート `projects/invoice-maker`
3. ZIP配布する場合: `cd dist && zip -r ../invoice-maker-dist.zip .`（英数字ファイル名）
4. 公開前チェック: docs/LEGAL.md の「要対応」項目、国税庁ページでの記載事項の再確認
