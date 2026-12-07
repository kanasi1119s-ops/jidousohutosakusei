# セキュリティチェック（Phase 5）
- [x] `npm audit`: 0件（high以上なし）
- [x] 秘密情報: ソース・設定に鍵/トークン/個人情報なし（`.env` 不使用）。コミット前に正規表現で走査（`sk-`, `ghp_`, `AKIA`, `BEGIN .* PRIVATE KEY` 等）し検出なし。gitleaks は環境に未導入のため未実施
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md` 参照。コピーレフト（GPL/AGPL）なし
- [x] 入力の扱い: ユーザー入力は `textContent`/`append(string)` のみで描画（`innerHTML` 不使用）。E2Eで `<img onerror>` が文字として表示されることを検証。インポートJSONは `parseAppData` で型を正規化・検証
- [x] CSP: `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'` 等。E2Eで外部ドメインへのリクエストが0件であることを検証
- [x] CSVインジェクション対策: 先頭が `= + @` または数値でない `-` のセルは `'` を前置
- [x] W2ではないため認証・CSRF等は対象外
- 残課題: gitleaks等によるコミット履歴スキャンの追加（CI）
