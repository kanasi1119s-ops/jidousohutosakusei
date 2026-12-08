# ふるさと納税上限額シミュレーター

年収と家族構成から、ふるさと納税の控除上限額（自己負担2,000円で済む寄附額）の目安を試算する、
**ブラウザ完結・登録不要・オフライン対応**の静的Webサイトです（サイト形態: W1）。

## 特徴
- 入力データはブラウザ内（localStorage）にのみ保存。外部通信ゼロ（CSPで担保）
- PWA対応: 一度開けばオフラインでも動作
- 全角数字・カンマ・「万」表記の入力に対応（例: `５００万`）
- 設定のJSONエクスポート/インポート、結果のCSVダウンロード（BOM付きUTF-8）
- レスポンシブ（375px〜1280px以上）

## セットアップ
```bash
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト
npm run build      # 静的ビルド（dist/）
npm run test:e2e   # E2E（初回のみ: npx playwright install chromium）
```

## データの保存場所
ブラウザの localStorage（キー `furusato-limit-simulator:input:v1`）。サーバーへは送信しません。

## 注意
試算は目安です。対象は給与所得者（令和8年=2026年寄附分）。詳細は `docs/LEGAL.md` と `docs/DESIGN.md`。
