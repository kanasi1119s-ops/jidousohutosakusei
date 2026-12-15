# invoice-maker-offline（インボイス対応 請求書メーカー）

請求書・見積書・納品書を、登録不要・ブラウザ完結で作成する静的Webサイトです（サイト形態: W1）。

- 入力データは端末のブラウザ内（localStorage）にのみ保存され、外部送信しません（CSPで `connect-src 'self'`）
- PWA対応でオフラインでも動作します
- 印刷 / PDF保存、明細CSV（BOM付きUTF-8）、バックアップJSON の入出力に対応

## 起動・テスト・ビルド

```bash
npm install
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト（Vitest）
npm run build      # dist/ に静的ファイルを出力
npm run preview    # ビルド結果の確認
npm run test:e2e   # E2E（Playwright。初回は npx playwright install chromium）
npm run verify     # 上記をまとめて実行
```

## データの保存場所
ブラウザの localStorage（キー `invoice-maker-offline:data:v1`）。発行者情報・作成中の書類・履歴を保存します。
ブラウザのデータ消去で消えるため、画面の「バックアップを保存（JSON）」を定期的に使ってください。

## ドキュメント
`docs/DESIGN.md` / `docs/DEBUG_LOG.md` / `docs/SECURITY.md` / `docs/LEGAL.md` / `docs/THIRD_PARTY_LICENSES.md` / `docs/RELEASE.md` / `docs/REPORT.md` / `docs/marketing/`
