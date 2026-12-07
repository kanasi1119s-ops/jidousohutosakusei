# サードパーティライセンス
本番配布物（`dist/`）にはサードパーティのランタイムコードを含みません（依存はすべて devDependencies）。
開発ツール依存（推移的含む98パッケージ）のライセンス内訳: MIT 81 / Apache-2.0 7 / BSD-3-Clause 2 / BSD-2-Clause 2 / ISC 3 / MPL-2.0 2 / MIT-0 1。GPL/AGPLなし。
主要: vite, vitest, typescript(Apache-2.0), @playwright/test(Apache-2.0), jsdom(MIT)。MPL-2.0 は開発ツール内の依存でありソース配布物に含まれない。
外部フォント・外部画像・CDNは不使用。アイコン（`public/icons/icon.svg`）は本プロジェクト用に自作。
