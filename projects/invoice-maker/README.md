# インボイス対応 請求書メーカー (invoice-maker)

登録不要・オフライン対応・**入力データがブラウザの外に出ない**、適格請求書（インボイス）の記載事項に沿った請求書作成Webサイトです。

- サイト形態: **W1（静的サイト／ブラウザ完結PWA）**。サーバー不要
- 主な機能: 税率別（10% / 軽減8% / 非課税）の集計と消費税の端数処理（税率ごとに1回）、税抜/税込入力、登録番号の形式チェック、印刷／PDF保存（ブラウザの印刷機能）、CSV出力（BOM付きUTF-8）、バックアップ(JSON)のエクスポート/インポート
- データの保存場所: ブラウザの localStorage（このブラウザ内のみ）。外部通信はCSPでブロックされます

## 開発
```
npm ci
npm run dev          # 開発サーバー
npm run check        # 型チェック + ユニットテスト
npm run build        # dist/ に静的ファイルを出力（相対パス base: './'）
npm run preview      # ビルド結果の確認
npm run test:e2e     # Playwright E2E（初回は npx playwright install chromium）
```

## 注意
本ツールは請求書作成の補助です。税務上の判断は専門家に相談してください。公開手順は `docs/RELEASE.md`、設計は `docs/DESIGN.md`、法務確認事項は `docs/LEGAL.md` を参照。
