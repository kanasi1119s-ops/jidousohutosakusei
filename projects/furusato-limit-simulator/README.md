# ふるさと納税 上限額シミュレーター

年収と家族構成から**ふるさと納税の控除上限額（目安）**を試算し、年内の寄附額・残り枠・ワンストップ特例（5自治体まで）の状況を管理する、**ブラウザ完結の静的サイト（W1）**です。

- 登録不要・入力データは端末のブラウザ内（localStorage）にのみ保存。外部通信ゼロ（CSPで担保）
- PWA対応: 一度開けばオフラインでも動作
- JSONバックアップ／CSV（BOM付きUTF-8）エクスポート
- 対象: 2026年分（給与所得者向けの簡易試算）

## 起動・ビルド

```bash
npm ci
npm run dev        # 開発サーバー
npm run check      # 型チェック
npm test           # ユニットテスト(Vitest)
npm run test:e2e   # E2E(Playwright。初回は npx playwright install chromium)
npm run build      # 型チェック + dist/ に静的ファイルを出力
npm run preview    # dist/ を配信して確認
```

`dist/` は相対パス(`base: './'`)でビルドされるため、サブディレクトリ配置でも動作します。

## データの保存場所
ブラウザの localStorage（キー `furusato-limit-simulator:state:v1`）。ブラウザのデータ削除で消えるため、画面の「バックアップ(JSON)を保存」を推奨します。

## 注意
結果は一般的な試算（目安）であり、控除額を保証するものではありません。詳細は `docs/LEGAL.md`。公開手順は `docs/RELEASE.md`。
