# セキュリティチェック（2026-12-14）
- [x] `npm audit`: 0件（実行時依存ゼロ、開発ツールのみ）
- [x] 秘密情報の混入: パターン検索（AWS/GitHubトークン/秘密鍵/api_key）で該当なし。gitleaksは環境に無く未実施
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。配布物に含まれる第三者コードなし。開発ツールにGPL/AGPLなし
- [x] XSS: ユーザー入力は`textContent`のみで描画（`innerHTML`は固定テンプレートのみ）。E2Eで検証
- [x] インポートJSON: `sanitizeInvoice`で型・長さ・列挙値を検証、明細200行上限
- [x] CSVインジェクション: 先頭が`= + - @`等のセルに`'`を付与
- [x] CSP: `default-src 'self'`、`connect-src 'self'`で外部通信を遮断
- 残課題: CSPはmetaタグ方式のため`frame-ancestors`等は指定不可（静的ホスティングのヘッダー設定は人間判断）
