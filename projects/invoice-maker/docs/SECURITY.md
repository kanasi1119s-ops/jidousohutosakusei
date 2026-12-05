# セキュリティチェック記録
- [x] `npm audit`: 脆弱性 0 件
- [x] 秘密情報の混入: ソース内にキー・トークン・個人情報なし（目視＋grep。gitleaks は未導入）
- [x] OSSライセンス: 本番配布物（dist）には依存パッケージが含まれない（自前コードのみ）。開発依存は MIT/Apache-2.0/ISC/BSD/MPL-2.0 等で、コピーレフト（GPL/AGPL）なし。→ `THIRD_PARTY_LICENSES.md`
- [x] XSS: `innerHTML` 不使用。XSS文字列のE2Eテストあり
- [x] CSP: 外部通信を禁止（`connect-src 'self'` など）
- [x] インポート検証: JSON 構文・型を `sanitizeInvoice` で検証。不正時はエラー表示
- [x] CSV: 先頭が `= + - @` のセルは `'` を付与
- 残課題: GitHub Pages 等で公開する場合、HTTPヘッダー（`X-Content-Type-Options` 等）は静的ホスティング側の制約で設定不可の場合あり
