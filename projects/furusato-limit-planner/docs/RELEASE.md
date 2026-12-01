# 公開手順書（人間が実行）

本番反映・Pages有効化・public化は**行っていません**。公開する場合の手順:

1. `docs/LEGAL.md` の★項目を確認し、必要なら `src/taxParams.ts` を一次情報に合わせて更新
2. 公開判断（リポジトリのpublic化／非公開のまま配布）
3. 静的ホスティングを選ぶ（GitHub Pages / Cloudflare Pages 等）。`vite.config.ts` は `base: './'` のためサブディレクトリでも動作
   - GitHub Pages: 同一リポジトリに `income-wall-simulator` 用のPagesワークフローがあり、**Pagesサイトは1リポジトリ1つ**。
     本プロジェクトを公開するなら別リポジトリへ切り出すのが簡単
   - 手動ビルド確認: `.github/workflows/furusato-limit-planner-pages.yml`（workflow_dispatch。dist をartifactにするだけ）
4. 手動配布: `npm ci && npm run build` → `dist/` を ZIP 化（例: `zip -r furusato-limit-planner-dist.zip dist`）
5. 独自ドメイン・決済・販売ページが必要な場合は人間が設定（秘密鍵等はリポジトリに置かない）
