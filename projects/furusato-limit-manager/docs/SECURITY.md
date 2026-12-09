# セキュリティチェック（2026-12-09）
- [x] `npm audit`: 修正前は devDependencies のみに high 3 / moderate 2 → `npm audit fix` で **0件**（本番依存は0件）
- [x] 秘密情報: ソース・設定を正規表現で走査（APIキー/秘密鍵/トークン形式）→ 検出なし。`gitleaks` は環境に無く未実行（要: CIまたは人間が公開前に実行）
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。コピーレフト（GPL/AGPL/LGPL）なし。配布物に含まれる実行時依存は0
- [x] XSS: `innerHTML` は固定テンプレートのみ（ユーザー入力は `textContent` で挿入）。E2Eで `<img onerror>` が実行されないことを確認
- [x] インポート検証: JSONを型・範囲・日付実在性で検証。不正なら既存データを保持
- [x] CSVインジェクション: `= + - @` で始まるセルに `'` を前置
- [x] CSP: `default-src 'self'; connect-src 'self'` 等。E2Eで外部ドメインへのリクエスト0件を確認
- [ ] 残課題: CSPは `<meta>` 指定のため `frame-ancestors` が使えない。ホスティング側でHTTPヘッダ設定ができる場合は設定推奨
- W2 項目は対象外（サーバーなし）
