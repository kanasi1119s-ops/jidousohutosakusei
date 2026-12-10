# セキュリティチェック（2026-12-10）
- [x] `npm audit`: 脆弱性 0件
- [x] 秘密情報: 検出なし（鍵・トークンを扱わない設計。`.env` 不要）
- [x] OSSライセンス: 本番配布物（dist）への依存パッケージはゼロ（vite/vitest/playwright/typescriptは開発専用）。ツリー全体は MIT/Apache-2.0/ISC/BSD/MPL-2.0 のみでGPL/AGPLなし。詳細は `docs/THIRD_PARTY_LICENSES.md`
- [x] XSS: ユーザー入力は textContent / value のみで描画（innerHTML は固定文字列のみ）。E2Eで `<img onerror>` が要素化されないことを確認
- [x] インポート検証: JSONはスキーマ検証・文字数/明細数上限あり
- [x] CSV: 先頭が `= + @` のセルに `'` を付与（Excel数式注入対策）
- [x] CSP: `default-src 'self'; connect-src 'self'`（外部通信ゼロ）
