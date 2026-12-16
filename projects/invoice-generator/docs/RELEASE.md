# 公開手順書（人間向け・未実行）
本セッションではデプロイ・public化・Pages有効化・ドメイン取得は行っていません。

## 事前確認済み
`npm run check` / `npm test` / `npm run build` / `npm run test:e2e` 成功、`npm audit` 0件、`dist/` の静的配信確認済み。

## 手順
1. `docs/LEGAL.md` の人間確認項目を完了する
2. ホスティング選択（`base: './'` のためサブディレクトリ可）
   - Cloudflare Pages / Netlify / Vercel: Root `projects/invoice-generator`、Build `npm run build`、Output `dist`
   - GitHub Pages: 既存の `.github/workflows/deploy-pages.yml` は income-wall-simulator 用。1リポジトリ=1 Pagesのため、複数サイトを載せる場合はワークフローの統合または別リポジトリ化（`git subtree split`）が必要
3. ZIP配布: `cd projects/invoice-generator && npm run build && cd dist && zip -r ../invoice-generator-dist.zip .`
4. 公開後、実機（スマホ/PC）で「印刷→PDF保存」とオフライン動作を確認
