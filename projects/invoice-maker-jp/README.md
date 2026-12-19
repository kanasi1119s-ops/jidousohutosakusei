# インボイス請求書メーカー (invoice-maker-jp)

適格請求書（インボイス）の記載事項に沿った請求書を作成し、印刷／PDF保存できる、**登録不要・オフライン対応のブラウザ完結Webサイト**です。サイト形態: **W1（静的サイト）**。

- 入力データはすべてブラウザ内（localStorage）に保存され、外部送信されません（CSPで外部通信を禁止）
- 税率（10%／8%軽減／非課税）ごとに区分して1回だけ端数処理（切り捨て／四捨五入／切り上げ）
- 保存済み請求書の一覧CSV（BOM付きUTF-8）、全データのJSONバックアップ／復元
- PWA対応（一度開けばオフライン可）、スマホ幅〜PC幅のレスポンシブ

## 起動・テスト
```
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト(Vitest)
npm run build      # 静的ビルド(dist/)
npm run test:e2e   # E2E(Playwright。事前に npx playwright install chromium)
```

## データの保存場所
ブラウザの localStorage（キー `invoice-maker-jp:data:v1`）。ブラウザのデータ削除で消えるため、JSONバックアップを推奨します。

## 注意
本ツールは書類作成の補助であり、税務・法律上の助言ではありません。詳細は `docs/LEGAL.md`。
