# セキュリティチェック

- [x] `npm audit`: 0件（2026-12-20）
- [x] 秘密情報: ソース・ドキュメント・コミット予定ファイルを走査し、キー/トークン/パスワードの混入なし（gitleaks は環境に無く、grep による走査）
- [x] OSSライセンス: docs/THIRD_PARTY_LICENSES.md
- [x] XSS: 動的な値は `textContent` で挿入。`innerHTML` は静的テンプレートと定数(選択肢ラベル)のみ。JSONインポートは許可キー・列挙値・数値のみ取り込み（`sanitizeInput`）。XSS文字列のE2Eあり
- [x] CSP: `default-src 'self'; connect-src 'self'` 等で外部通信を禁止（E2Eで外部リクエスト0件を確認）
- [x] CSVインジェクション: セル先頭の `= + @` および数値でない `-` 始まりを無害化
- 該当なし: W2向け項目（認証・CSRF等）
