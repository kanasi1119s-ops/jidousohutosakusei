# セキュリティ確認（Security）
- [x] `npm audit`: 脆弱性 0件
- [x] 秘密情報: ソース・設定に鍵/トークン/個人情報なし（grep確認。履歴は本リポジトリ共通でコミット前に確認）
- [x] OSSライセンス: 本番配布物に含まれる依存パッケージはゼロ。開発ツールは MIT/Apache-2.0/ISC/BSD/MPL-2.0（開発のみ、配布物に含まれない）。GPL/AGPLなし → `THIRD_PARTY_LICENSES.md`
- [x] XSS: ユーザー入力は textContent / value 経由のみ（innerHTML不使用）。E2Eで検証
- [x] CSP: `default-src 'self'`、`connect-src 'self'` で外部通信を遮断
- [x] インポート検証: フォーマットID・型・範囲を検証し、失敗時は既存データを変更しない
- [x] CSVインジェクション: 先頭が `= + @ -` の文字列セルは `'` を前置
- [-] W2項目（認証・CSRF等）: 対象外（W1）
