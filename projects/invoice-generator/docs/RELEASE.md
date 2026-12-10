# 公開手順（人間が実施）
1. `npm ci && npm run build` → `dist/` が静的ファイル一式（`base: './'` のためサブディレクトリ配置可）
2. 公開先を選ぶ: GitHub Pages / Cloudflare Pages など。**有効化・public化・ドメイン設定は人間が判断**
3. 公開前に `docs/LEGAL.md` の要対応項目を完了する
4. ZIP化する場合: `cd dist && zip -r ../invoice-generator.zip .`（英数字ファイル名）
5. CI: `.github/workflows/invoice-generator-ci.yml`（push時にcheck/test/build/E2E）
