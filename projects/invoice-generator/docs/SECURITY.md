# セキュリティチェック（2026-12-21）

- [x] `npm audit`: 0件
- [x] 本番配布物の依存パッケージ: **ゼロ**（開発ツールのみ）
- [x] 秘密情報: 固定パターン（ghp_/github_pat_/AKIA/秘密鍵ヘッダ）のgrepで検出なし。`gitleaks` は環境に無く未実施
- [x] XSS: ユーザー入力は `textContent` で描画。`innerHTML` は固定テンプレートのみ。E2Eで `<img onerror>` が実行されないことを確認
- [x] CSP: `default-src 'self'` ほか。外部通信なし（`connect-src 'self'`）。インライン style/script なし
- [x] インポートJSON: 型・長さ・件数を検証してサニタイズ（`parseBackup`、ユニットテストあり）
- [x] CSVインジェクション: 先頭 `= + - @` を `'` でエスケープ
- 残課題: `localStorage` は暗号化されない。共用PCでの利用は非推奨である旨をLPに記載済み。
