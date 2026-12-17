# セキュリティチェック（2026-12-17）
- [x] `npm audit`: 初回 5件（critical1/high2/moderate2、いずれも devDependencies の vite/vitest/ws/source-map-js）→ `npm audit fix` で 0件。本番依存は元々0件
- [x] 秘密情報: ソース・設定にAPIキー等なし（`.env` 不要）。コミット履歴にも含まれない
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。実行時依存パッケージはゼロ（devDependenciesのみ）
- [x] XSS: ユーザー入力は `textContent` / DOM API でのみ描画。ユーザー入力を `innerHTML` に渡さない（`innerHTML` は固定文言のみ）
- [x] インポート検証: `parseAppData` で型・形式を検証、台帳は `validateDonation` で再検証、5MB上限、自治体名50文字切り詰め
- [x] CSV数式インジェクション対策: 先頭が `= + - @ TAB CR` のセルに `'` を付与
- [x] CSP: `default-src 'self'; connect-src 'self'` 等で外部通信を遮断（E2Eで外部リクエストゼロを確認）
- 注: GitHub Pages では meta CSP のみ（HTTPヘッダ設定不可）。`frame-ancestors` は meta では効かない
