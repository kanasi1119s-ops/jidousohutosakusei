# ふるさと納税 控除上限プランナー

ふるさと納税の**控除上限額を試算**し、**今年の寄附を記録して残り枠を管理**する、ブラウザ完結のWebサイトです。

- サイト形態: **W1（静的サイト／ブラウザ完結・PWA）**。サーバー不要
- 登録不要・入力データは外部送信なし（CSPで外部通信を禁止）・オフラインでも動作
- 計算式: 控除上限額 = 住民税所得割額 × 20% ÷ (90% − 所得税率 × 1.021) + 2,000円
- 2つのモード: **目安モード**（年収から概算）／**正確モード**（住民税決定通知書の所得割額を入力）
- 寄附記録: 自治体・金額・日付・申請方法（ワンストップ／確定申告）。ワンストップの5自治体超を警告
- バックアップ: データJSONのエクスポート／インポート、寄附記録のCSV（BOM付きUTF-8）

## 開発

```bash
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト(Vitest)
npm run build      # 型チェック + 静的ビルド (dist/)
npm run test:e2e   # E2E(Playwright。初回は npx playwright install chromium)
```

## データの保存場所

ブラウザの `localStorage`（キー: `furusato-limit-planner:state:v1`）のみ。サーバーには送信されません。
端末を変える場合は「データをエクスポート(JSON)」→「インポート」で移行できます。

## ドキュメント

`docs/DESIGN.md` 設計 / `docs/DEBUG_LOG.md` デバッグ記録 / `docs/SECURITY.md` / `docs/LEGAL.md` /
`docs/RELEASE.md` 公開手順 / `docs/marketing/` 訴求文 / `docs/REPORT.md` 日次レポート要約
