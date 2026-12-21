# 公開手順書（人間向け・実行はしていません）

本オーケストレーターは、ドメイン取得・本番デプロイ・public化・Pages有効化・課金設定を行いません。

## 事前チェック（済み）
- [x] `npm run build` 成功 / ユニット15件・E2E30件成功 / `npm audit` 0件
- [x] `dist/` を静的HTTPサーバーで配信して動作確認（`docs/DEBUG_LOG.md` Round 3）
- [x] ネットワーク遮断でも動作

## 人間が行う手順
1. 公開前に `docs/LEGAL.md` の「要対応」（一次情報URL・基準日の追記、プライバシー/利用規約の確定）を完了する
2. リポジトリのpublic化の判断（`kanasi1119s-ops/jidousohutosakusei` 内 `projects/invoice-generator/`）
3. 静的ホスティング: ビルドコマンド `npm run build`、出力 `projects/invoice-generator/dist`、Root Directory `projects/invoice-generator`（`base: './'` のためサブディレクトリ配置可）。GitHub Pages を使う場合は、既存の `deploy-pages.yml` を参考にワークフローを追加し、Pagesを有効化する
4. ZIP配布: `cd projects/invoice-generator && npm run build && cd dist && zip -r ../invoice-generator-dist.zip .`
5. 有料版を用意する場合: 販売プラットフォーム設定、署名鍵の生成・保管（秘密鍵はリポジトリに置かない）、特商法表記
