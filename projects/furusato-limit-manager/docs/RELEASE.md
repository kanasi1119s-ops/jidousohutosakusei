# 公開手順書（人間向け・本セッションでは本番反映していません）
1. **事前確認**: `docs/LEGAL.md` の「要対応」を解消（特に税制パラメータの一次情報確認）。`gitleaks detect` を実行
2. **ローカル最終確認**: `npm ci && npm run check && npm test && npm run build && npm run test:e2e`
3. **GitHub Pages で公開する場合**（人間の判断）
   - リポジトリ Settings → Pages → Source を「GitHub Actions」に設定（private のままの公開可否はプランに依存）
   - Actions タブで「Deploy furusato-limit-manager to GitHub Pages (manual)」を実行
   - ビルドは `base: './'` のためサブディレクトリ配置でも動作
4. **静的ZIPで配布**: `npm run build` 後 `cd dist && zip -r ../furusato-limit-manager-dist.zip .`（ファイル名は英数字）→ 任意の静的ホスティングへ
5. 公開後: スマホ実機で表示・オフライン動作・CSVをExcelで開いて文字化けがないこと
6. 年次更新: 毎年、控除・税率・基準日（`src/thresholds.ts` の `AS_OF`）を更新
