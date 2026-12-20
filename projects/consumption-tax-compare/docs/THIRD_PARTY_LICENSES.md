# サードパーティライセンス

## 本番配布物（dist/）
実行時依存パッケージは**ゼロ**（`license-checker --production` で自プロジェクトのみ）。外部フォント・CDNなし。

## 開発ツール（配布物に含まれない）
`license-checker-rseidelsohn --summary` の結果（2026-12-20）:
MIT 82 / Apache-2.0 7 / ISC 3 / BSD-2-Clause 2 / BSD-3-Clause 2 / MPL-2.0 2 / MIT-0 1。
- GPL/AGPL: なし
- MPL-2.0 の2件は `lightningcss`（Viteの内部依存、ビルド時のみ）。ファイル単位のコピーレフトで、改変せず利用しており配布物に含まれない
- Apache-2.0: Playwright, TypeScript 等（開発時のみ）
