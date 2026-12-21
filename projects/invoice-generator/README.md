# 請求書ジェネレーター（invoice-generator）

登録不要・オフライン対応の請求書作成ツールです。ブラウザだけで動作し、入力内容は端末の外へ送信されません。

- サイト形態: **W1（静的サイト／ブラウザ完結 PWA）**
- 主な機能: 明細入力、税率（10%/8%）ごとの消費税計算（税率ごとに1回の端数処理）、登録番号の記載、源泉徴収税額の目安計算、PDF保存（ブラウザの印刷機能）、請求書の保存・再編集、一覧CSV・バックアップJSONの書き出し／読み込み
- データの保存場所: ブラウザの `localStorage`（キー `invoice-generator:v1`）。**ブラウザのデータ削除で消えるため、定期的にバックアップJSONを書き出してください。**
- 外部通信: なし（CSPで `default-src 'self'`、外部CDN・Webフォントなし）

## 開発

```bash
npm ci
npm run dev          # 開発サーバー
npm run check        # 型チェック + ユニットテスト
npm run build        # dist/ に静的ファイルを出力
npm run preview      # ビルド結果を確認
npm run test:e2e     # Playwright E2E（ビルドして実行）
```

初回のE2E実行前に `npx playwright install chromium` が必要な場合があります。

## ドキュメント

`docs/DESIGN.md`（設計）/ `docs/DEBUG_LOG.md`（デバッグ3ラウンド）/ `docs/SECURITY.md` / `docs/LEGAL.md` / `docs/RELEASE.md`（公開手順・人間向け）/ `docs/marketing/`（LP・商品説明・SNS）

## 免責

本ツールは一般的な計算・書式の提供であり、税務・法律上の助言ではありません。
