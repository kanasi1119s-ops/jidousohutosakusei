# セキュリティチェック（2026-12-04）
- [x] `npm audit`: 0件（`npm audit fix` 後）
- [x] 秘密情報: ソース・設定に鍵/トークンなし（grep確認。gitleaks は環境に無く未実施）。`.env` 不使用
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。本番配布物はランタイム依存ゼロ。GPL/AGPL なし
- [x] XSS: `innerHTML` 不使用（`textContent` / DOM API のみ）、E2Eで確認
- [x] CSP: `default-src 'self'` ほかで外部通信を禁止（index.html の meta）。※ meta CSP は frame-ancestors 等を設定できないため、ホスティング側ヘッダーでの追加を `docs/RELEASE.md` に記載
- [x] インポートJSONは型・有限数を検証し、必要4項目のみ採用
- W2要素なし（認証・CSRF等は対象外）
