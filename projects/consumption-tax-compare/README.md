# 消費税 申告方式かんたん比較

個人事業主向けに、**本則課税・簡易課税・2割特例・3割特例**の納付額を並べて比較するWebサイトです。

- サイト形態: **W1（静的サイト／ブラウザ完結・PWA）**。サーバー不要
- 登録不要・入力データは外部送信なし（CSPで外部通信を禁止）・オフライン動作
- 状態: MVP。制度値は `src/thresholds.ts` に集約（基準日 2026-11-29、**一次情報での確認は未実施**）

## 使い方（開発）

```bash
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト（Vitest）
npm run test:e2e   # E2E（Playwright。初回は npx playwright install chromium）
npm run build      # dist/ に静的ファイルを生成（相対パス base: './'）
npm run preview    # ビルド結果の確認
```

## データの保存場所

入力はブラウザの localStorage（キー `consumption-tax-compare:input:v1`）にのみ保存されます。
JSON でエクスポート／インポート、比較結果は CSV（BOM付きUTF-8）で保存できます。

## 免責

概算ツールであり税務上の助言ではありません。詳細は `docs/LEGAL.md`・`docs/DESIGN.md` を参照してください。
