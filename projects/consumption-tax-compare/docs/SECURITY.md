# セキュリティチェック（2026-11-29）
- [x] `npm audit`: 初回 high 2/moderate 2（vite・source-map-js・@vitest/mocker、いずれも開発ツール）→ `npm audit fix` で **0件**
- [x] 秘密情報: ソース・設定に鍵/トークン/個人情報なし（`gitleaks` は環境に無いため、grepで `token|secret|key|password` を確認）
- [x] OSSライセンス: `docs/THIRD_PARTY_LICENSES.md` 参照。コピーレフト無し
- [x] 入力の扱い: `innerHTML` は固定文言とコード内定数（事業区分名・方式名・理由文）のみ。ユーザー入力は数値化してから表示し、HTMLに直接埋め込まない。JSONインポートは型・列挙値を検証
- [x] CSP: `default-src 'self'` ＋ `connect-src 'self'` で外部通信を遮断。外部CDN/Webフォントなし
- [x] W2項目: 該当なし（サーバー無し）
- 残課題: CSPは `<meta>` のため `frame-ancestors` は効かない。ホスティング側ヘッダでの設定を推奨
