# 公開手順書（人間向・本番反映は未実施）

1. 公開前チェック: `docs/LEGAL.md` の「要人間確認」を完了（特に `src/rules.ts` を国税庁の一次情報と照合し、基準日を更新）
2. `npm ci && npm run check && npm test && npm run build`
3. 公開方法（いずれか。**人間が実施**）
   - GitHub Pages: `.github/workflows/consumption-tax-compare-deploy.yml`（手動実行のみ）を、Pages有効化後に Actions から実行
   - 静的ホスティング: `dist/` 一式をアップロード（相対パスのためサブディレクトリでも動作）
   - ZIP: `cd dist && zip -r ../consumption-tax-compare-dist.zip .`
4. 公開後: オフライン動作とCSPエラー(コンソール)が無いことを確認
