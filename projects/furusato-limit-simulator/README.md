# ふるさと納税 上限額シミュレーター

給与収入と家族構成からふるさと納税の控除上限額の目安を試算し、寄附額の累計と残り枠を管理する、
**登録不要・ブラウザ完結・オフライン対応**の静的Webサイトです（サイト形態: W1）。

- 対象: 2026年分（令和8年分）の寄附。給与収入のみの会社員等（年収2,000万円以下）を想定
- 入力データ・寄附台帳はブラウザの localStorage にのみ保存。外部通信は一切行いません（CSPで担保）
- JSON でバックアップ／復元、CSV（BOM付きUTF-8）でダウンロード可能
- 計算は目安であり、税務上の助言ではありません（`docs/LEGAL.md` 参照）

## 起動・テスト

```bash
npm ci
npm run dev          # 開発サーバー
npm run check        # 型チェック
npm test             # ユニットテスト (Vitest)
npm run test:e2e     # E2E (Playwright。初回は npx playwright install chromium)
npm run build        # dist/ に静的ファイルを出力（相対パスのためサブディレクトリ配置可）
npm run preview      # ビルド結果の確認
```

## データの保存場所

ブラウザの localStorage（キー `furusato-limit-simulator:data:v1`）。端末・ブラウザごとに独立しています。

## ドキュメント

`docs/DESIGN.md` / `DEBUG_LOG.md` / `SECURITY.md` / `LEGAL.md` / `RELEASE.md` / `THIRD_PARTY_LICENSES.md` / `REPORT.md` / `marketing/`
