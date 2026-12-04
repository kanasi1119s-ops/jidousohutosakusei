# サードパーティライセンス
本番配布物（dist/）にはランタイム依存パッケージを含まない（自作コードのみ）。開発時のみの依存（devDependencies: @playwright/test, jsdom, typescript, vite, vitest とその推移的依存）は `license-checker` で確認し、MIT / Apache-2.0 / ISC / BSD / MPL-2.0 / MIT-0 のみ（GPL/AGPL なし）。本プロジェクト自体の `UNLICENSED` 表示は自作の独自ライセンスのため。
再生成: `npx license-checker --summary`
