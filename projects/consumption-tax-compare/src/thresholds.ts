// 制度値の定義。改正があった場合はこのファイルだけを更新する。
// 基準日: 2026-11-29。出典は民間解説記事・検索結果ベースで、国税庁一次情報での確認は未実施（要人間確認）。

export const AS_OF = '2026-11-29'

export type Category = 1 | 2 | 3 | 4 | 5 | 6
export type Rate = 10 | 8

export const CATEGORY_LABELS: Record<Category, string> = {
  1: '第1種（卸売業）',
  2: '第2種（小売業・農林水産業の飲食料品）',
  3: '第3種（製造業・建設業など）',
  4: '第4種（飲食店業・その他）',
  5: '第5種（サービス業・運輸通信業など）',
  6: '第6種（不動産業）',
}

// みなし仕入率（簡易課税）
export const DEEMED_PURCHASE_RATE: Record<Category, number> = {
  1: 0.9,
  2: 0.8,
  3: 0.7,
  4: 0.6,
  5: 0.5,
  6: 0.4,
}

// 国税（消費税）の税率（税込価格に対する按分に使う）。地方消費税は国税額の 22/78。
export const NATIONAL_RATE_PERMILLE: Record<Rate, number> = { 10: 78, 8: 62.4 }
export const LOCAL_TO_NATIONAL_NUM = 22
export const LOCAL_TO_NATIONAL_DEN = 78

export const SIMPLIFIED_LIMIT_YEN = 50_000_000 // 簡易課税: 基準期間の課税売上高
export const SPECIAL_LIMIT_YEN = 10_000_000 // 2割・3割特例／免税: 基準期間の課税売上高

export const WARI2_LAST_YEAR = 2026 // 個人事業者の2割特例は令和8年分が最後
export const WARI3_YEARS: readonly number[] = [2027, 2028] // 3割特例（令和9・10年分、個人事業者のみ）

export const YEAR_OPTIONS = [2026, 2027, 2028, 2029, 2030] as const

export const SOURCE_NOTE =
  '制度の前提: 2割特例は令和8年（2026年）分が最後、3割特例は令和9・10年（2027・2028年）分の個人事業者向け措置、' +
  '簡易課税は基準期間の課税売上高5,000万円以下で事前届出が必要、という解説に基づきます。' +
  '3割特例と簡易課税の併用可否・細部の適用要件は未確認のため、国税庁の公表情報で必ずご確認ください。'
