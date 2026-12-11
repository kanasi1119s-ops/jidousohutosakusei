# 公開手順書（人間が実施）

公開・決済・ドメイン関連は自動では行っていません。以下は人間が判断・実行してください。

1. `docs/LEGAL.md` の★要対応を完了（特に税制パラメータの一次情報照合。**年末の公開を急ぐ場合でも未照合のまま公開しない**）
2. 静的ファイル一式: `npm ci && npm run build` → `dist/` をそのまま任意の静的ホスティングへ（`base: './'` のためサブディレクトリでも動作）
3. GitHub Pages を使う場合: リポジトリの Settings → Pages で GitHub Actions を有効化し、
   `.github/workflows/furusato-limit-tracker-pages.yml` を手動実行（`workflow_dispatch` のみ）。リポジトリのpublic化判断も人間が行う
4. ZIP配布: `cd dist && zip -r ../furusato-limit-tracker-dist.zip .`（ファイル名は英数字のみ）
5. 独自ドメイン・SNS告知・広告は人間の判断で（`docs/marketing/` に草稿あり）
6. 公開後に制度が変わったら `src/thresholds.ts` を更新し、`CHANGELOG.md` を追記して再ビルド
