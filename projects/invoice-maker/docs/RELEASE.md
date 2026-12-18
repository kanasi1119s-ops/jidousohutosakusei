# 公開手順書（人間が実行。本番反映はこのセッションでは行っていません）
1. `docs/LEGAL.md` の★項目を確認・対応
2. 公開先を決める（GitHub Pages / Cloudflare Pages 等の静的ホスティング）
3. GitHub Pages の場合: リポジトリ Settings → Pages で GitHub Actions を有効化し、`.github/workflows/invoice-maker-pages.yml` を手動実行（workflow_dispatch）。※リポジトリのpublic化判断も人間
4. ZIP配布する場合: `npm ci && npm run build` の後、`dist/` を `invoice-maker-dist.zip` に圧縮（英数字ファイル名）
5. 公開後確認: 日本語表示、オフライン再読込、印刷プレビュー、CSV(BOM)
