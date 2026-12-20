# 消費税 納付額比較（2割・3割特例対応）

本則課税・簡易課税・2割特例・3割特例の消費税納付額を並べて比較する、**ブラウザ完結の静的サイト（W1）**です。

- 登録不要 / 入力データは外部送信されません（CSPで外部通信を禁止、外部CDN・Webフォントなし）
- PWA対応: 一度開けばオフラインでも動作
- 設定のJSONエクスポート/インポート、結果のCSV（BOM付きUTF-8）ダウンロード
- データの保存場所: ブラウザの `localStorage`（キー `consumption-tax-compare:input:v1`）のみ

> 試算は一般的な目安です。制度設定（`src/rules.ts`）は公開前に国税庁の一次情報で確認してください（`docs/LEGAL.md`）。

## 必要環境
Node.js 20 以上（22 で検証）

## 起動・テスト・ビルド
```
npm ci
npm run dev            # 開発サーバー
npm run check          # 型チェック
npm test               # ユニットテスト（Vitest）
npx playwright install chromium   # 初回のみ
npm run test:e2e       # E2E（Playwright。ビルド＋プレビューを自動起動）
npm run build          # dist/ に静的ファイル出力（base は相対パス）
```

## 構成
- `src/rules.ts` 制度パラメータ（税率・みなし仕入率・適用期間）
- `src/calc.ts` 計算ロジック / `src/numparse.ts` 入力パース・表示整形
- `src/csv.ts` / `src/storage.ts` エクスポート・保存 / `src/main.ts` UI
- 詳細は `docs/DESIGN.md`、公開手順は `docs/RELEASE.md`
