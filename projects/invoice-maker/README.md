# インボイス請求書メーカー（invoice-maker）

適格請求書（インボイス）の記載項目に沿って請求書を作成し、ブラウザの印刷機能で PDF 保存できる Web サイトです。

- **サイト形態**: W1（静的サイト／ブラウザ完結、PWA）
- **登録不要・外部通信ゼロ**: 入力データはブラウザ（localStorage）にのみ保存。CSP で外部通信を禁止
- **オフライン対応**: 一度開けばネットワークなしで動作（Service Worker）
- **主な機能**: 税率別（10% / 軽減8% / 非課税）の区分集計、税率ごと1回の端数処理（切捨/四捨五入/切上）、税込・税抜入力、源泉徴収（10.21% / 20.42%）、請求書の保存、JSON バックアップ、明細 CSV（BOM付きUTF-8）、印刷用レイアウト

## 開発

```bash
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト（Vitest）
npm run build      # 静的ビルド（dist/）
npm run test:e2e   # E2E（Playwright。初回は npx playwright install chromium）
```

## データの保存場所

ブラウザの localStorage（キー `invoice-maker:v1`）。ブラウザのデータ削除で消えるため、画面の「バックアップ（JSON）」で定期的にエクスポートしてください。

## 注意

請求書作成の補助ツールです。税務上の判断は国税庁の公表情報や税理士にご確認ください。詳細は `docs/LEGAL.md`。
