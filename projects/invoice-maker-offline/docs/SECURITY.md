# セキュリティチェック（2026-12-15）
- [x] `npm audit`: 0件
- [x] 秘密情報: ソース・設定に鍵/トークンなし（検索確認）。`.env` 不使用
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md`。本番配布物に含まれる依存は無し（ランタイム依存ゼロ）。開発依存にGPL/AGPLなし（MPL-2.0はビルドツール内、配布物に非同梱）
- [x] XSS: ユーザー入力は常に `textContent`/テキストノードで描画（`src/dom.ts`）。`innerHTML`/`eval` 不使用。E2Eで `<script>`・`<img onerror>` 入力が実行されないことを確認
- [x] CSP: `default-src 'self'; connect-src 'self'` 等により外部通信を遮断。E2Eで外部リクエスト0件を確認
- [x] インポート検証: JSON/CSVは型・長さ・列挙値を検証して取り込み（`sanitizeAppData`）。CSV出力は数式注入対策（先頭 `= + @ -` の無害化）
- 残課題: Service Workerは同一オリジンのみキャッシュ。ホスティング側で追加のセキュリティヘッダー（任意）を設定するとよい
