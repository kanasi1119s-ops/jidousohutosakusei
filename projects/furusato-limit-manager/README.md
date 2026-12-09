# ふるさと納税 上限額ミニ管理（furusato-limit-manager）

給与所得者向けに **ふるさと納税の控除上限額の目安を試算** し、**寄附済み額・残り枠・ワンストップ特例の自治体数（5自治体まで）** を管理する、ブラウザ完結のWebサイトです。

- サイト形態: **W1（静的サイト／ブラウザ完結・PWA）** — サーバー不要
- 登録不要・入力データは外部送信なし（CSPで外部通信を禁止）・オフライン動作
- データの保存場所: ブラウザの `localStorage`（キー `furusato-limit-manager:data:v1`）。JSONでエクスポート／インポート、寄附一覧はCSV（BOM付きUTF-8）で出力できます。

## 開発
```
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト（Vitest）
npm run build      # 型チェック + 静的ビルド（dist/）
npm run test:e2e   # E2E（Playwright。事前に build は不要、自動で実行）
npm run preview    # ビルド成果物の確認
```
初回のE2E実行前に `npx playwright install chromium` が必要な場合があります。

## ドキュメント
`docs/DESIGN.md`（設計）/ `docs/DEBUG_LOG.md`（デバッグ3ラウンド）/ `docs/SECURITY.md` / `docs/LEGAL.md` / `docs/RELEASE.md`（公開手順・人間向け）/ `docs/marketing/`（LP・商品説明・SNS）/ `docs/REPORT.md`

## 注意
一般的な試算であり、税務上の助言ではありません。計算根拠・基準日・既知の差異は `src/thresholds.ts` と `docs/LEGAL.md` を参照してください。
