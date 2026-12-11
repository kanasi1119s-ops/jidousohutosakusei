# セキュリティチェック（2026-12-11）
- [x] `npm audit`: 0件
- [x] 秘密情報の混入: 正規表現による走査で検出なし（gitleaks は環境に無く未使用）。履歴は新規ファイルのみ
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。本番配布物に含まれる依存パッケージはゼロ（素のTS＋Vite出力）
- [x] XSS: ユーザー入力はすべて `textContent`／属性設定で描画。`innerHTML` 不使用
- [x] CSP: `default-src 'self'; connect-src 'self'` 等で外部通信を遮断。E2Eで外部リクエスト0件を確認
- [x] インポート検証: CSV/JSONとも型・範囲・件数・サイズを検証。CSVは数式インジェクション対策（先頭 = + - @ を無害化）
- [x] W2項目: 該当なし（サーバーなし）
- 残課題: なし（gitleaks での再走査を公開前に推奨）
