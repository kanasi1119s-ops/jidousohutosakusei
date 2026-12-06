export interface Threshold {
  id: string
  label: string
  manYen: number
  category: 'tax' | 'social'
  description: string
  /** 一次情報等で金額を確認できているか。false の場合は画面に「要確認」と表示する */
  confirmed: boolean
}

export const AS_OF = '2026-12-06'

export const SOURCE_NOTE =
  '各しきい値は財務省の令和8年度税制改正の解説（令和8年3月31日成立・公布の所得税法等の一部を改正する法律）および' +
  '厚生労働省・日本年金機構の公表内容に基づく一般的な目安です（基準日: ' +
  AS_OF +
  '）。「要確認」と表示した項目は、最新の一次情報での金額確認が完了していません。' +
  '制度は今後も変更される可能性があります。最終判断の前には必ず国税庁・厚生労働省の最新の公表情報、または税理士・社会保険労務士にご確認ください。'

export const THRESHOLDS: Threshold[] = [
  {
    id: 'resident-tax',
    label: '100万円の壁',
    manYen: 100,
    category: 'tax',
    description: '住民税がかかり始める目安（自治体・控除の内容により異なります）',
    confirmed: false,
  },
  {
    id: 'social-106',
    label: '106万円の壁（旧基準）',
    manYen: 106,
    category: 'social',
    description:
      '月額賃金8.8万円の要件に相当する旧基準です。この賃金要件は2026年10月1日に撤廃され、現在は主に週20時間以上などで加入を判定します（下の週20時間の判定を参照）',
    confirmed: true,
  },
  {
    id: 'social-130',
    label: '130万円の壁',
    manYen: 130,
    category: 'social',
    description: '配偶者などの扶養（社会保険の被扶養者）から外れる目安',
    confirmed: false,
  },
  {
    id: 'spouse-160',
    label: '160万円の壁',
    manYen: 160,
    category: 'tax',
    description:
      '配偶者特別控除が満額から段階的に縮小し始める目安（令和7年度改正後の水準。令和8年度改正による変動は未確認）',
    confirmed: false,
  },
  {
    id: 'income-tax',
    label: '178万円の壁',
    manYen: 178,
    category: 'tax',
    description: '所得税がかかり始める目安（課税最低限。令和8年分以後、令和8年度税制改正による水準）',
    confirmed: true,
  },
  {
    id: 'spouse-201',
    label: '201万円の壁',
    manYen: 201,
    category: 'tax',
    description: '配偶者特別控除がなくなる目安（令和8年度改正による変動は未確認）',
    confirmed: false,
  },
]

/** 社会保険（短時間労働者）の適用判定で用いる週の所定労働時間の基準 */
export const SOCIAL_WEEKLY_HOURS = 20
