# 公開手順書（人間が実行）
本番反映はまだ行っていません。以下は人間が判断・実行します。

1. 公開前チェック: `docs/LEGAL.md` の「要対応」（一次情報URLの確認・追記、規約/プライバシー方針の確認）
2. ビルド: `npm ci && npm run build` → `dist/`
3. 静的ホスティングのいずれか:
   - **Cloudflare Pages / Netlify**: `dist/` をアップロード（ビルドコマンド `npm run build`、出力 `dist`、ルートは `projects/furusato-limit-simulator`）
   - **GitHub Pages**: Pages は1リポジトリ1サイトのため、既存の `deploy-pages.yml`（income-wall-simulator用）との切り替えか、本プロジェクトを独立リポジトリへ移して有効化する
   - **ZIP配布**: `cd dist && zip -r ../furusato-limit-simulator-dist.zip .`
4. 公開後: 実機（スマホ）で表示・オフライン動作・CSVのExcel表示を確認
5. 年次更新: 毎年、税制改正（基礎控除・給与所得控除・特定扶養等）と期限日（`src/donations.ts` の `TARGET_YEAR`・各期限）を更新する
6. 独自ドメイン・public化・広告/アフィリエイト導入は人間が判断（アフィリエイトは広告表示義務に注意）
