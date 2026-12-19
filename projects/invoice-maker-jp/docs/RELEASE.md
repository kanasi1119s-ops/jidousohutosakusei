# 公開手順書（人間が実施）
1. 内容確認後、公開方針を決める（リポジトリpublic化は人間判断）
2. `npm ci && npm run build` で `dist/` を生成（`base: './'` のためサブディレクトリでも動作）
3. 静的ホスティングへ配置: GitHub Pages / Cloudflare Pages 等（有効化は人間）。ZIPにする場合は英数字ファイル名（例: `invoice-maker-jp-dist.zip`）
4. 公開後、オフライン動作・印刷を実機で確認
5. 独自ドメイン・決済連携・SNS告知は人間の承認後に実施
