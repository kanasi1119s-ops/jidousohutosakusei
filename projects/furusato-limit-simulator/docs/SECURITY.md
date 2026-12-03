# セキュリティチェック（2026-12-03）
- [x] `npm audit`: 初回 5件（moderate 2 / high 3、vite・vitest・ws 等の開発ツール）→ `npm audit fix` で **0件**。修正後に全テスト成功を確認
- [x] 秘密情報: ソース・履歴に APIキー/トークン/個人情報なし（パターン検索で確認。gitleaks は未導入）
- [x] OSSライセンス: 本番配布物（dist）に含まれる外部依存は **ゼロ**（自作コードのみ）。開発依存にGPL/AGPLなし。詳細は THIRD_PARTY_LICENSES.md
- [x] XSS: ユーザー入力は `textContent` / `value` でのみ描画。`innerHTML` は固定の静的テンプレートのみ。E2Eで `<img onerror>` が実行されないことを確認
- [x] インポート検証: JSONは `app` 識別子・型・日付・金額を検証し、不正行は除外。5MB超は拒否
- [x] CSVインジェクション: 先頭が `= + - @` のセルは `'` を前置して無害化
- [x] CSP: `default-src 'self'; connect-src 'self'` で外部通信を遮断
- [x] 外部通信・解析・外部フォント・CDN: なし
- 残課題: 公開ホスティング側でのセキュリティヘッダー（HSTS 等）は人間が選定するホスティングに依存
