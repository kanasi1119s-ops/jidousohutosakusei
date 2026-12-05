# 公開手順書（人間が実行）
本番反映は自動では行っていません。以下は人間が判断・実行してください。

1. `docs/LEGAL.md` の「要人間確認」を解消（特に国税庁の一次情報での記載事項確認）
2. LICENSE の方針決定
3. 公開方法を選ぶ
   - **GitHub Pages**: リポジトリ設定で Pages を有効化 → Actions から `invoice-maker-pages`（手動実行）を実行。リポジトリの public 化が必要な場合あり（プランによる）
   - **Cloudflare Pages 等**: ビルドコマンド `npm run build`、ルート `projects/invoice-maker`、出力 `dist`
   - **ZIP配布**: `npm ci && npm run build` → `dist/` を `invoice-maker-dist.zip` に圧縮して任意の静的ホスティングへ
4. 公開後、`https://<host>/<path>/` で表示・オフライン動作（一度開いた後に機械を機内モードにして再読込）を確認
5. 独自ドメイン・販売アカウント接続・SNS告知は人間が実施
