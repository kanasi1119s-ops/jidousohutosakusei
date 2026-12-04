# 新NISA積立シミュレーター (nisa-tsumitate-simulator)

毎月の積立額・初期投資額・想定年利・運用年数から、将来の評価額（月次複利）と新NISA枠（年間360万円・生涯1,800万円）の使い方、課税口座との税負担の差の目安を試算する、**ブラウザ完結の静的Webサイト**です。

- サイト形態: **W1**（静的サイト / PWA。サーバー不要）
- 登録不要・入力データは外部送信されません（CSPで外部通信を禁止、外部CDN・Webフォントなし）
- 一度開けばオフラインでも動作（Service Worker）
- データの保存場所: ブラウザの localStorage（この端末内のみ）。JSONでエクスポート/インポート可能、結果はCSV（BOM付きUTF-8）でダウンロード可能

## 開発

```bash
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック (tsc --noEmit)
npm test           # ユニットテスト (Vitest)
npm run build      # 型チェック + 静的ビルド (dist/)
npm run test:e2e   # E2E (Playwright。初回は npx playwright install chromium)
npm run preview    # ビルド結果の確認
```

## 計算仕様
- 月利 = (1 + 年利)^(1/12) − 1。毎月初に積立 → 月内で運用、年末評価額を表示
- 課税口座の概算税額 = 運用益 × 20.315%（最終売却時のみ・損益通算等は考慮しない）
- 手数料・信託報酬・為替・インフレ・分配金の再投資タイミングは考慮しない

詳細は `docs/DESIGN.md`、公開手順は `docs/RELEASE.md`、法務は `docs/LEGAL.md` を参照。
