# セキュリティチェック（Phase 5）
- [x] `npm audit`: 0件
- [x] 秘密情報: 検出なし（コード内にキー・トークン無し。`.env`不要）
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。本番配布物に含まれる依存パッケージはゼロ。GPL/AGPLなし
- [x] XSS: `innerHTML`は静的テンプレートのみ（ユーザー入力は`textContent`/`.value`で設定）。E2Eで`<img onerror>`入力が実行されないことを確認
- [x] CSP: `default-src 'self'`、`connect-src 'self'`（外部通信ゼロ）
- [x] インポート検証: `sanitizeInvoice`で型・長さ・列挙値を検証、不正ファイルは拒否
- [x] CSVインジェクション: 先頭が `= + @` のセルにアポストロフィを付与（ユニットテストあり）
- 残課題: なし（W2要素なし）
