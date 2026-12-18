# セキュリティチェック (2026-12-18)
- [x] `npm audit`: 0件
- [x] 本番依存パッケージ: ゼロ（`npm ls --omit=dev` が空）
- [x] 秘密情報: ソース/テスト/設定をキーワード検索し検出なし（gitleaks は未使用。コミット履歴は本プロジェクト分のみ）
- [x] XSS: `innerHTML` は使うが、ユーザー入力はすべて `escapeHtml` を通す。E2Eで `<img onerror>`・`<script>` が実行されないことを検証
- [x] CSP: `default-src 'self'; connect-src 'self'` 等で外部通信を遮断（インラインstyle/script不使用）
- [x] インポート: JSON検証・型/長さのサニタイズ（`sanitizeData`）、不正ファイルは拒否
- [x] CSV: 数式インジェクション対策（先頭 `= + - @` に `'` 付与）
- 残課題: gitleaks等でのコミット履歴スキャン（CIへの追加は任意）
