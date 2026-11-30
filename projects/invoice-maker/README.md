# 請求書メーカー（invoice-maker）

インボイス制度（適格請求書）の記載事項に沿った請求書を作成し、ブラウザの印刷機能でPDF保存できる、**ブラウザ完結の静的Webサイト（サイト形態 W1）**です。

- 登録不要・サーバー不要。入力データはこの端末のブラウザ（localStorage）にのみ保存され、外部通信はゼロです（CSPで担保）
- PWA対応。一度開けばオフラインでも動作します
- 税率（10% / 8%軽減 / 0%）ごとに合計して消費税を1回だけ端数処理（切り捨て・四捨五入・切り上げを選択）
- 保存した請求書の一覧、複製、CSV一覧出力（Excel向けBOM付きUTF-8）、JSONバックアップ/インポート
- スマホ幅（375px）〜PC幅（1280px以上）に対応

## 開発

Node.js 20以上（22で検証）が必要です。

```bash
npm install
npm run dev          # 開発サーバー
npm run check        # 型チェック
npm test             # ユニットテスト（Vitest）
npm run build        # 型チェック + 静的ビルド（dist/）
npm run preview      # ビルド結果の確認
npm run test:e2e     # E2E（Playwright。初回は `npx playwright install chromium`）
```

## データの保存場所

- ブラウザの localStorage（キー `invoice-maker:v1`）。ブラウザのデータ削除・端末変更で失われるため、画面下部の「バックアップ(JSON)をダウンロード」で定期保存してください
- ダウンロードするファイル名は英数字のみ（例: `invoices-2026-11-30.csv`）

## ドキュメント

`docs/DESIGN.md` / `docs/SECURITY.md` / `docs/LEGAL.md` / `docs/RELEASE.md` / `docs/DEBUG_LOG.md` / `docs/REPORT.md` / `docs/marketing/`

## 免責

本ツールは請求書作成の補助であり、適格請求書としての要件充足・税額の正確性を保証するものではありません。税務・法律の助言ではありません。
