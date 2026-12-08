# セキュリティチェック（2026-12-08）
- [x] `npm audit`: 初期 high/moderate あり（vite・vitest・source-map-js等、開発ツールのみ）→ `npm audit fix` で **0件**に解消、更新後に全テスト成功
- [x] 秘密情報: ソース・コミット履歴に APIキー/トークン/個人情報なし（grep確認。gitleaksは環境に無く未使用）
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。本番配布物の依存はゼロ。GPL/AGPLなし
- [x] XSS: ユーザー入力を innerHTML に埋め込まない（結果表示は textContent、表は数値のみ生成）。JSONインポートは型・範囲を検証
- [x] CSP: `default-src 'self'` ほか。外部通信ゼロをE2Eで検証
- [x] W2項目: 該当なし（サーバーなし）
