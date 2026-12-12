# セキュリティチェック
- [x] `npm audit`: 0件（`npm audit fix` 実施後）
- [x] 秘密情報: ソース・設定に鍵/トークン/個人情報なし（`.env` 不要）。専用スキャナ（gitleaks）は環境になく未実施、grepで確認
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`
- [x] XSS: ユーザー入力は `textContent` のみで描画（`innerHTML` は固定テンプレートのみ）。JSONインポートは数値型を検証
- [x] CSP: `default-src 'self'` 等で外部通信を遮断。Service Worker は同一オリジンのみ
- [ ] W2要件（認証・CSRF等）: 該当なし
