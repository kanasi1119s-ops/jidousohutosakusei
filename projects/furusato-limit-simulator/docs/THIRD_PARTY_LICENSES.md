# サードパーティライセンス

**本番配布物（dist/）に同梱される外部ライブラリはありません。** アプリ本体は自作コードのみです。

開発・テスト用の依存（配布物には含まれない）: vite / vitest / jsdom / typescript / @playwright/test とその推移的依存。
`license-checker` による集計では MIT・Apache-2.0・ISC・BSD・MPL-2.0 等で、GPL/AGPL 系は検出されませんでした
（ライセンス表記のない `UNLICENSED` が1件ある場合は自プロジェクト本体の private package です）。
再生成: `npx license-checker --summary`
