# セキュリティチェック
- [x] `npm audit`: 実行結果は REPORT.md に記載
- [x] 秘密情報: 含まれない（APIキー・トークン無し。`.env`不要）
- [x] ライセンス: `docs/THIRD_PARTY_LICENSES.md`
- [x] XSS: ユーザー入力は `textContent` のみで描画。E2Eで検証済み
- [x] CSP: `default-src 'self'; connect-src 'self'` で外部通信を遮断
- [x] インポート: スキーマ検証・サイズ/件数/金額上限
- [x] CSVインジェクション: 先頭が `= + - @` の文字列項目に `'` を付与
- 残課題: ホスティング側でのセキュリティヘッダー（HTTPヘッダCSP）は公開時に人間が検討
