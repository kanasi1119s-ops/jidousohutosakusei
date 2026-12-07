# 公開手順書（人間向け・実行していません）
事前確認済み: `npm run check` / `npm test` / `npm run test:e2e` / `npm run build` 成功、`dist/` の静的配信確認、オフライン動作確認、`npm audit` 0件。
1. （任意）リポジトリのpublic化を判断
2. 静的ホスティングの有効化（GitHub Pages / Cloudflare Pages 等）。`vite.config.ts` は `base: './'` のためサブディレクトリ配置可。`projects/invoice-generator` で `npm ci && npm run build` → `dist/` を配置。※ 本プロジェクト専用のPagesワークフローは意図的に作成していません（有効化は人間が判断）
3. 配布ZIP: `cd dist && zip -r ../invoice-generator-dist.zip .`（ファイル名は英数字）
4. 独自ドメインを使う場合は人間が取得・DNS設定
5. 公開前に `docs/LEGAL.md` の★項目を確認
6. 有料版を作る場合: 署名付きライセンスキー（Ed25519等）の秘密鍵は人間が生成・保管し、リポジトリに置かない。販売プラットフォーム接続も人間が実施
