# 公開手順書（人間が実行。本番反映はAIでは行っていません）
1. 法務・プライバシー・出典URL（`docs/LEGAL.md` の要確認項目）を確認
2. リポジトリを public にするか判断（privateのままでもGitHub Pages利用可否はプランによる）
3. GitHub Pages: 本リポジトリの `.github/workflows/deploy-nisa-pages.yml` を確認し、Settings → Pages → Source を「GitHub Actions」に設定して手動実行（workflow_dispatch）。※ 既存の `deploy-pages.yml`（年収の壁）と同じ `pages` 同時実行グループ・同一サイトを使うため、**1つのPagesサイトに複数プロジェクトを載せる場合はワークフローを統合**するか、Cloudflare Pages 等を別途利用すること
4. 別ホスティング（Cloudflare Pages 等）: ビルドコマンド `npm run build`、出力 `dist`、ルート `projects/nisa-tsumitate-simulator`
5. 可能ならホスティング側ヘッダーで `Content-Security-Policy`（frame-ancestors 'none' を含む）、`Content-Type: text/html; charset=utf-8` を設定
6. ZIP配布: `npm run build && cd dist && zip -r ../nisa-tsumitate-simulator-dist.zip .`
7. サブディレクトリ配置でも動作（`base: './'`）
