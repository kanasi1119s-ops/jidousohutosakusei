# 公開手順書（人間向け・本番反映は未実施）

## 前提
- 現状はprivateリポジトリ内の `projects/invoice-maker/`。公開判断・ホスティング有効化は人間が行う
- 公開前に `docs/LEGAL.md` の「★要対応」を完了すること

## A. 静的ファイル一式のZIPで配布/アップロード
```bash
cd projects/invoice-maker
npm ci && npm run build
cd dist && zip -r ../invoice-maker-dist.zip .
```
`base: './'` のため、任意のサブディレクトリ配置でも動作する（Round 3で確認）。`dist/` を任意の静的ホスティングへアップロード。

## B. GitHub Pages（有効化は人間）
1. リポジトリのSettings → Pages → Source を「GitHub Actions」に設定（privateリポジトリでのPages利用可否はプランに依存）
2. Actionsタブで `Deploy invoice-maker to GitHub Pages` を手動実行（`workflow_dispatch` のみ。自動では動きません）
3. 既存の `deploy-pages.yml`（income-wall-simulator）と同一リポジトリでは公開サイトは1つのため、どちらを公開するか、または別リポジトリ/Cloudflare Pagesへ分離するかを決める

## C. Cloudflare Pages 等
ビルドコマンド `npm run build`、出力 `dist`、ルートディレクトリ `projects/invoice-maker`。

## 公開後確認
- 初回アクセス後にネットワークを切って再読み込みしても開けること
- 日本語表示・CSV（Excelで開いて文字化けしないこと）・印刷プレビューのA4収まり
