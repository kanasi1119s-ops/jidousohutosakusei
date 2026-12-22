export interface Threshold {
  id: string
  label: string
  manYen: number
  category: 'tax' | 'social'
  description: string
  /** 官公庁の公表内容で金額を照合できているか。false の場合は画面に「要確認」と表示する */
  confirmed: boolean
  /** true の場合は「金額未満」が条件。金額ちょうどで超過扱いになる */
  exclusive?: boolean
}

export const AS_OF = '2026-12-22'

/** 表示している金額が対象とする収入の年 */
export const TARGET_YEAR_LABEL = '2026年（令和8年）1〜12月の給与収入'

export const SOURCE_NOTE =
  '各しきい値は国税庁・財務省・総務省・厚生労働省・日本年金機構の公表内容などに基づく一般的な目安です（対象: ' +
  TARGET_YEAR_LABEL +
  '、基準日: ' +
  AS_OF +
  '）。「要確認」と表示した項目は、官公庁の資料で金額を照合できていないか、自治体や条件によって金額が変わります。' +
  '制度は今後も変更される可能性があります。'

export const THRESHOLDS: Threshold[] = [
  {
    id: 'resident-tax',
    label: '119万円の壁',
    manYen: 119,
    category: 'tax',
    description:
      '住民税がかかり始める目安（2027年度に課税される分）。お住まいの自治体により約112万〜119万円と異なります',
    confirmed: false,
  },
  {
    id: 'social-130',
    label: '130万円の壁',
    manYen: 130,
    category: 'social',
    description:
      '配偶者や親などの社会保険の扶養から外れる目安（130万円未満が条件。19歳以上23歳未満は配偶者を除き150万円未満）',
    confirmed: false,
    exclusive: true,
  },
  {
    id: 'spouse-136',
    label: '136万円の壁',
    manYen: 136,
    category: 'tax',
    description: '配偶者が配偶者控除を受けられる上限の目安（超えると配偶者特別控除の対象になります）',
    confirmed: true,
  },
  {
    id: 'spouse-169',
    label: '169万円の壁',
    manYen: 169,
    category: 'tax',
    description: '配偶者特別控除が満額（38万円）でなくなり、段階的に縮小し始める目安',
    confirmed: true,
  },
  {
    id: 'income-tax',
    label: '178万円の壁',
    manYen: 178,
    category: 'tax',
    description: '所得税がかかり始める目安（給与収入のみの場合。2026年分・2027年分の水準）',
    confirmed: true,
  },
  {
    id: 'spouse-207',
    label: '207万円の壁',
    manYen: 207,
    category: 'tax',
    description: '配偶者特別控除がなくなる目安',
    confirmed: true,
  },
]

/** 社会保険（短時間労働者）の適用判定で用いる週の所定労働時間の基準 */
export const SOCIAL_WEEKLY_HOURS = 20
