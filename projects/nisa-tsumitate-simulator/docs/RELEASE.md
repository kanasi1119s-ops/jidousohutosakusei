# 公開手順書（人間が実行）
1. `docs/LEGAL.md` の要人間確認項目を完了する
2. 枠・税率の数値を金融庁・国税庁の最新ページで再確認し、必要なら `src/limits.ts` を更新
3. 公開方法のどれか:
   - GitHub Pages: リポジトリ設定でPagesを有効化し、`projects/nisa-tsumitate-simulator` をビルドして `dist/` を配信するワークフローを追加（`.github/workflows/deploy-pages.yml` を参考に作業ディレクトリを変更）
   - Cloudflare Pages 等: ルート `projects/nisa-tsumitate-simulator`、ビルド `npm run build`、出力 `dist`
   - ZIP配布: `npm run build` 後 `cd dist && zip -r ../nisa-tsumitate-simulator-dist.zip .`
4. `base: './'` のためサブディレクトリ配置可
5. 独自ドメイン・広告・アフィリエイト等は人間の判断で実施
