# ふるさと納税 上限額・寄付記録（furusato-limit-tracker）

ふるさと納税の控除上限額の目安を試算し、今年の寄付額を記録して「残り枠」を確認できる、
**登録不要・オフライン対応・ブラウザ完結**のWebサイトです（サイト形態: W1 静的サイト）。

- 入力データはこのブラウザの `localStorage` にのみ保存され、外部へは一切送信されません（CSPで担保）
- 寄付記録はCSV（BOM付きUTF-8、Excelで開いても文字化けしない）、全データはJSONで保存・復元できます
- ワンストップ特例の自治体数（5自治体まで）と、上限超過を警告します

## 開発

```bash
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト(Vitest)
npm run build      # 静的ファイルを dist/ に出力（相対パス）
npm run test:e2e   # E2E(Playwright。初回は npx playwright install chromium)
npm run verify     # 上記をまとめて実行
```

## データの保存場所
ブラウザの `localStorage`（キー: `furusato-limit-tracker:state:v1`）。ブラウザのデータ消去で失われるため、
画面の「全データをバックアップ(JSON)」で定期的に保存してください。

## 注意
計算結果は一般的な試算による**目安**です。税制パラメータは `src/thresholds.ts` に集約しており、
一次情報での照合が必要な項目は `docs/LEGAL.md` に列挙しています。公開前に必ず確認してください。
