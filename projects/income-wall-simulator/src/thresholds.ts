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

export const AS_OF = '2026-12-24'

/** 対応している「収入を得る年」（1〜12月） */
export const INCOME_YEARS = [2026, 2027] as const
export type IncomeYear = (typeof INCOME_YEARS)[number]

/** 端末の日付から最初に表示する年を決める（対応外の年は近い方の年にする） */
export function defaultIncomeYear(now: Date): IncomeYear {
  return now.getFullYear() >= 2027 ? 2027 : 2026
}

/** 端末の日付が、対応している年より後かどうか */
export function isAfterSupportedYears(now: Date): boolean {
  return now.getFullYear() > INCOME_YEARS[INCOME_YEARS.length - 1]
}

export function yearLabel(year: IncomeYear): string {
  return `${year}年（令和${year - 2018}年）1〜12月の給与収入`
}

export function sourceNote(year: IncomeYear): string {
  return (
    '各しきい値は国税庁・財務省・総務省・厚生労働省・日本年金機構の公表内容などに基づく一般的な目安です（対象: ' +
    yearLabel(year) +
    '、基準日: ' +
    AS_OF +
    '）。「要確認」と表示した項目は、官公庁の資料で金額を照合できていないか、自治体や条件によって金額が変わります。' +
    '制度は今後も変更される可能性があります。'
  )
}

/** 短時間労働者の社会保険の企業規模要件（厚生年金の被保険者数） */
export function companySizeNote(year: IncomeYear): string {
  return year === 2026
    ? '厚生年金の被保険者数が51人以上の勤務先'
    : '厚生年金の被保険者数が2027年9月までは51人以上、2027年10月からは36人以上の勤務先'
}

export function thresholdsFor(year: IncomeYear): Threshold[] {
  return [
    {
      id: 'resident-tax',
      label: '119万円の壁',
      manYen: 119,
      category: 'tax',
      description:
        `住民税がかかり始める目安（${year + 1}年度に課税される分）。お住まいの自治体により約112万〜119万円と異なります`,
      confirmed: false,
    },
    {
      id: 'social-130',
      label: '130万円の壁',
      manYen: 130,
      category: 'social',
      description:
        '配偶者や親などの社会保険の扶養から外れる目安（130万円未満が条件。19歳以上23歳未満は配偶者を除き150万円未満、60歳以上や一定の障害がある方は180万円未満）。2026年4月からは、労働条件通知書などの賃金（手当・賞与を含む）から見込む年収で認定される場合があります',
      confirmed: true,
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
}

/** 社会保険（短時間労働者）の適用判定で用いる週の所定労働時間の基準 */
export const SOCIAL_WEEKLY_HOURS = 20
