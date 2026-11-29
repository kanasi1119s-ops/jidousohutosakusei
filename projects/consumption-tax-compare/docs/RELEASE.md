# 公開手順書（人間向）
1. 上記 `docs/LEGAL.md` の要人間確認項目（一次情報の確認）を完了する
2. `src/thresholds.ts` の基準日・値を確認/更新し、`npm test` が通ることを確認
3. 静的ホスティングを選ぶ（GitHub Pages / Cloudflare Pages 等）。GitHub Pages は1リポジトリ1サイトのため、
   既存 `deploy-pages.yml`（income-wall-simulator）との併用不可。本サイト用は `consumption-tax-compare-pages.yml`（手動実行）
4. 手動ZIP配布: `npm ci && npm run build && cd dist && zip -r ../consumption-tax-compare-dist.zip .`
5. リポジトリのpublic化・独自ドメインは人間が判断
※ 簡易課税の2027年分届出期限（2026-12-31）に間に合わせるなら、公開は12月中旬までが望ましい
