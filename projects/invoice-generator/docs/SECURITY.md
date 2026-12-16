# セキュリティチェック（2026-12-16）
- [x] `npm audit`: 0件（本番依存パッケージはゼロ。開発依存のみ）
- [x] 秘密情報: リポジトリ内にAPIキー・トークン等なし（正規表現スキャン。gitleaks未導入）
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。コピーレフト(GPL/AGPL)なし。MPL-2.0は開発ツール内のみで配布物に含まれない
- [x] XSS: ユーザー入力は `textContent`/`createTextNode` 経由でのみ描画（`innerHTML` 不使用）。E2Eで `<img onerror>` 入力を検証
- [x] CSP: `default-src 'self'` で外部通信を禁止
- [x] インポート検証: `parseImport` が型・長さ・件数・数値範囲を検証し、5MB超は拒否
- [x] CSVインジェクション: `=` `+` `@` 始まりのセルを無害化
- [ ] 残課題: gitleaks等による履歴スキャンはCIに未導入（任意）
