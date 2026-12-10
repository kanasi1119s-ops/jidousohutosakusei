# インボイス請求書ジェネレーター

適格請求書（インボイス）の記載事項（発行者名・登録番号・税率ごとの対象額と税額 等）に沿った請求書を、
**登録不要・ブラウザ内だけ・オフライン対応**で作成し、印刷機能でPDF保存できるサイトです（サイト形態: W1）。

## 起動・テスト
```
npm install
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト
npm run build      # dist/ に静的ファイルを出力
npm run test:e2e   # E2E（Playwright。初回は npx playwright install chromium）
```

## データの保存場所
入力中の内容はブラウザの localStorage にのみ保存されます。外部送信はありません（CSPで `connect-src 'self'`）。
バックアップは「データ保存（JSON）」「明細CSV」で行います。

## 主な仕様
- 消費税は税率（10%/8%）ごとに合計して1回だけ端数処理（切り捨て/四捨五入/切り上げ選択）
- 明細の金額は 数量×単価 を円未満四捨五入
- 登録番号は「T+13桁」の形式のみ検証（国税庁の登録有無の照会は行いません）
- 全角数字・カンマ入力に対応、CSVはBOM付きUTF-8、ファイル名は英数字のみ

詳細: `docs/DESIGN.md` / `docs/DEBUG_LOG.md` / `docs/SECURITY.md` / `docs/LEGAL.md` / `docs/RELEASE.md`
