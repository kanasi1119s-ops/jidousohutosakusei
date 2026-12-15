# 公開手順書（人間向け・未実行）
自動では行いません: public化、GitHub Pages有効化、独自ドメイン、決済接続。

## 確認済み
- [x] `npm run verify` 成功（型・ユニット・ビルド・E2E）
- [x] 静的配信（`vite preview`）で動作、`base: './'` によりサブディレクトリ配置可
- [x] オフライン動作（E2Eでネットワーク遮断後にリロード）

## 手順
1. `docs/LEGAL.md` の人間確認項目を完了
2. ホスティング: GitHub Pages（Pages有効化。`.github/workflows/deploy-pages.yml` は現状 income-wall-simulator 用。本プロジェクトを公開する場合は `paths` と `working-directory` を差し替え）／Cloudflare Pages等（Root: `projects/invoice-maker-offline`、Build: `npm run build`、Output: `dist`）
3. ZIP配布: `npm run build && cd dist && zip -r ../invoice-maker-offline-dist.zip .`
4. 公開後、実機で印刷→PDF保存、オフライン起動を確認
