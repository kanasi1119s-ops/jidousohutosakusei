# セキュリティチェック（Phase 5）

- [x] `npm audit`: 0件
- [x] 秘密情報: ソース・設定に鍵/トークン/個人情報なし（`grep` で確認。gitleaks 未導入のため目視＋パターン検索）
- [x] OSSライセンス: 本番配布物の依存パッケージはゼロ（`npm ls --prod` が空）。開発ツールは MIT/Apache-2.0/ISC/BSD/MPL-2.0。GPL/AGPL なし
- [x] XSS: ユーザー入力は `textContent` で挿入。`innerHTML` は固定テンプレートのみ（E2Eでタグ入り自治体名を検証）
- [x] インポート検証: `parseState` で型・数値を検証、不正時は例外で状態を変更しない（E2E/ユニットで検証）
- [x] CSP: `default-src 'self'; connect-src 'self'` 等で外部通信を禁止
- [x] CSVの数式インジェクション: 先頭が `= + - @` の値は `'` を前置
- [x] W2項目（認証・CSRF等）: サーバーなしのため該当なし
