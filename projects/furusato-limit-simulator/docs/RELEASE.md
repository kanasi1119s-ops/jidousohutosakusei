# 公開手順書（人間が実行。本番反映は自動では行っていません）
1. 法務チェックの「要人間確認」項目（`docs/LEGAL.md`）を完了する
2. リポジトリを公開する場合は public 化を判断（GitHub Pages の無料プランは public が前提）
3. GitHub Pages を有効化する場合: Settings → Pages → Source: GitHub Actions。ワークフロー `.github/workflows/furusato-limit-simulator-pages.yml` を手動実行（workflow_dispatch）
4. ZIPで配布する場合: `npm ci && npm run build` → `dist/` の中身をZIP（例: `furusato-limit-simulator.zip`）。任意の静的ホスティングに置く（相対パスなのでサブディレクトリでも動作）
5. 独自ドメイン・広告・アフィリエイト・SNS告知は人間が判断・実施
6. 毎年の改正に合わせて `src/calc.ts` の控除額・`TARGET_YEAR`・`AS_OF` を更新する
