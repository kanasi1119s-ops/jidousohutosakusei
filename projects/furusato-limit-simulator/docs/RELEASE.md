# 公開手順書（人間向け・未実行）

本オーケストレーターは公開・デプロイ・ドメイン取得・課金設定を行いません。

## 事前確認（済）
`npm run check` / `npm test` / `npm run build` / `npm run test:e2e` が成功。

## 手順
1. `docs/LEGAL.md` の★要対応を確認（特に一次情報の確認）
2. 公開判断（リポジトリpublic化は任意。GitHub Pages有効化は Settings → Pages）
3. 静的ホスティング: ビルドコマンド `npm run build`、出力 `projects/furusato-limit-simulator/dist`、Root Directory `projects/furusato-limit-simulator`。`base: './'` のためサブディレクトリ配置可
4. ZIP配布: `npm run build && cd dist && zip -r ../furusato-limit-simulator-dist.zip .`
5. 年内に使ってもらうため、公開は12/31までが望ましい（人間判断）
