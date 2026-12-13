# 公開手順書（人間向け・未実行）
本オーケストレーターは本番デプロイ・public化・GitHub Pages有効化・ドメイン取得を行っていません。

## 事前確認済み
- [x] `npm run check` / `npm test`（21件）/ `npm run test:e2e`（32件）/ `npm run build` 成功
- [x] 新規cloneでの再現、`dist/`をサブディレクトリ配置の静的サーバーで配信して表示確認（`base: './'`）
- [x] オフライン動作（E2E）、`npm audit` 0件

## 人間の作業
1. `LEGAL.md` の★項目を確認
2. 公開先を選ぶ: GitHub Pages / Cloudflare Pages 等。`npm ci && npm run build` の出力 `dist/` を配置（相対パスなのでサブディレクトリ可）
3. GitHub Pagesを使う場合は既存の `.github/workflows/deploy-pages.yml` を参考に、本プロジェクト用ワークフローを作成して有効化（Pages有効化は人間）
4. ZIP配布する場合: `cd dist && zip -r ../invoice-generator-dist.zip .`（英数字のファイル名）
5. 独自ドメイン・販売アカウント接続・有料版を行う場合は別途判断（ライセンスキーは署名方式、秘密鍵はリポジトリ外で保管）
