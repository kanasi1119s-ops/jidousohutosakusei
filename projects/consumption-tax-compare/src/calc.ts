import {
  LOCAL_TO_NATIONAL_DEN,
  LOCAL_TO_NATIONAL_NUM,
  MAX_YEN,
  PERIODS,
  SIMPLIFIED_BASE_LIMIT_YEN,
  SIMPLIFIED_CATEGORIES,
  THREE_WARI_PERCENT,
  TWO_WARI_PERCENT,
  type PeriodId,
  type SimplifiedCategory,
} from './rules'

export interface TaxInput {
  period: PeriodId
  /** 免税事業者からインボイス発行事業者（課税事業者）になったか */
  fromExempt: boolean
  /** 基準期間の課税売上高（税抜・円） */
  baseSalesYen: number
  /** 課税売上（税込・円）標準税率10% */
  sales10Yen: number
  /** 課税売上（税込・円）軽減税率8% */
  sales8Yen: number
  /** 課税仕入（税込・円）標準税率10%（適格請求書のある仕入として全額控除できる前提） */
  purchases10Yen: number
  /** 課税仕入（税込・円）軽減税率8% */
  purchases8Yen: number
  simplifiedCategory: SimplifiedCategory
}

export type MethodId = 'standard' | 'simplified' | 'two-wari' | 'three-wari'

export interface MethodResult {
  id: MethodId
  label: string
  eligible: boolean
  /** 適用できない/注意すべき理由・補足 */
  notes: string[]
  nationalYen: number
  localYen: number
  totalYen: number
}

export interface CompareResult {
  /** 売上税額（国税部分） */
  salesTaxNationalYen: number
  /** 課税標準額合計（千円未満切捨て後・税抜） */
  taxableBaseYen: number
  methods: MethodResult[]
  /** 適用可能な方式のうち納付額（合計）が最小のもの */
  cheapestId: MethodId
}

function toBig(n: number): bigint {
  return BigInt(Math.trunc(n))
}

/** 税込金額 → 税抜課税標準額（千円未満切捨て） */
export function taxableBase(taxIncluded: number, ratePercent: 10 | 8): number {
  const num = toBig(taxIncluded) * 100n
  const den = BigInt(100 + ratePercent)
  const exTax = num / den
  return Number((exTax / 1000n) * 1000n)
}

/** 100円未満切捨て（0以上の納付税額用） */
function floor100(n: number): number {
  return Math.floor(n / 100) * 100
}

/** 国税部分の売上税額（課税標準額×7.8% / 6.24%、1円未満切捨て） */
export function salesTaxNational(base10: number, base8: number): number {
  const v = (toBig(base10) * 780n + toBig(base8) * 624n) / 10000n
  return Number(v)
}

/** 国税部分の仕入税額（割戻し計算: 税込×7.8/110 または 6.24/108、1円未満切捨て） */
export function purchaseTaxNational(p10: number, p8: number): number {
  const num = toBig(p10) * 78n * 10800n + toBig(p8) * 624n * 1100n
  return Number(num / (1100n * 10800n))
}

function split(nationalRaw: number): { nationalYen: number; localYen: number } {
  if (nationalRaw >= 0) {
    const national = floor100(nationalRaw)
    const local = floor100(Math.floor((national * LOCAL_TO_NATIONAL_NUM) / LOCAL_TO_NATIONAL_DEN))
    return { nationalYen: national, localYen: local }
  }
  // 還付（マイナス）は概算として100円単位の切捨ては行わない
  const local = -Math.floor((-nationalRaw * LOCAL_TO_NATIONAL_NUM) / LOCAL_TO_NATIONAL_DEN)
  return { nationalYen: nationalRaw, localYen: local }
}

function methodResult(
  id: MethodId,
  label: string,
  eligible: boolean,
  notes: string[],
  nationalRaw: number,
): MethodResult {
  const { nationalYen, localYen } = split(nationalRaw)
  return { id, label, eligible, notes, nationalYen, localYen, totalYen: nationalYen + localYen }
}

export function validateInput(input: TaxInput): string[] {
  const errors: string[] = []
  const fields: Array<[string, number]> = [
    ['基準期間の課税売上高', input.baseSalesYen],
    ['課税売上（10%）', input.sales10Yen],
    ['課税売上（8%）', input.sales8Yen],
    ['課税仕入（10%）', input.purchases10Yen],
    ['課税仕入（8%）', input.purchases8Yen],
  ]
  for (const [name, v] of fields) {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      errors.push(`${name}は数値で入力してください。`)
    } else if (v < 0) {
      errors.push(`${name}は0以上で入力してください。`)
    } else if (v > MAX_YEN) {
      errors.push(`${name}は${MAX_YEN.toLocaleString('ja-JP')}円以下で入力してください。`)
    }
  }
  if (!PERIODS.some((p) => p.id === input.period)) errors.push('課税期間の選択が不正です。')
  if (!SIMPLIFIED_CATEGORIES.some((c) => c.id === input.simplifiedCategory)) {
    errors.push('簡易課税の事業区分の選択が不正です。')
  }
  return errors
}

export function compare(input: TaxInput): CompareResult {
  const period = PERIODS.find((p) => p.id === input.period)
  if (!period) throw new Error('invalid period')
  const category = SIMPLIFIED_CATEGORIES.find((c) => c.id === input.simplifiedCategory)
  if (!category) throw new Error('invalid category')

  const base10 = taxableBase(input.sales10Yen, 10)
  const base8 = taxableBase(input.sales8Yen, 8)
  const salesTax = salesTaxNational(base10, base8)
  const purchaseTax = purchaseTaxNational(input.purchases10Yen, input.purchases8Yen)

  // 本則課税
  const standard = methodResult(
    'standard',
    '本則課税',
    true,
    [
      '実際の課税仕入（適格請求書等のある仕入）を全額控除できる前提の概算です。免税事業者等からの仕入れの経過措置（7割・5割・3割控除）は含みません。',
    ],
    salesTax - purchaseTax,
  )

  // 簡易課税
  const simplifiedNotes: string[] = [
    `事業区分は1種類のみの前提（${category.label}・みなし仕入率${category.deemedPercent}%）。複数区分がある場合は別途計算が必要です。`,
    '適用には、適用を受けようとする課税期間の開始前までに「消費税簡易課税制度選択届出書」の提出が必要です。',
  ]
  const simplifiedEligible = input.baseSalesYen <= SIMPLIFIED_BASE_LIMIT_YEN
  if (!simplifiedEligible) {
    simplifiedNotes.unshift('基準期間の課税売上高が5,000万円を超えるため、簡易課税は選択できません。')
  }
  const simplifiedDeduction = Math.floor((salesTax * category.deemedPercent) / 100)
  const simplified = methodResult(
    'simplified',
    '簡易課税',
    simplifiedEligible,
    simplifiedNotes,
    salesTax - simplifiedDeduction,
  )

  // 2割特例
  const twoNotes: string[] = ['売上税額の20%を納付する方式です（仕入の集計は不要）。']
  let twoEligible = true
  if (!period.twoWari) {
    twoEligible = false
    twoNotes.unshift('2割特例は2026年9月30日を含む課税期間までで終了しています（この課税期間は対象外）。')
  }
  if (!input.fromExempt) {
    twoEligible = false
    twoNotes.unshift('免税事業者からインボイス発行事業者になった事業者のみが対象です。')
  }
  const two = methodResult(
    'two-wari',
    '2割特例',
    twoEligible,
    twoNotes,
    salesTax - Math.floor((salesTax * (100 - TWO_WARI_PERCENT)) / 100),
  )

  // 3割特例
  const threeNotes: string[] = [
    '売上税額の30%を納付する方式です。令和8年度税制改正で設けられた、個人事業者の令和9年分・令和10年分のみの措置です。',
    '基準期間の課税売上高の上限など、細かな要件は解説により記載が異なります。必ず国税庁の最新情報で確認してください。',
  ]
  let threeEligible = true
  if (!period.threeWari) {
    threeEligible = false
    threeNotes.unshift('3割特例は個人事業者の令和9年分・令和10年分が対象です（この課税期間は対象外）。')
  }
  if (!input.fromExempt) {
    threeEligible = false
    threeNotes.unshift('免税事業者からインボイス発行事業者になった個人事業者が対象です。')
  }
  const three = methodResult(
    'three-wari',
    '3割特例',
    threeEligible,
    threeNotes,
    salesTax - Math.floor((salesTax * (100 - THREE_WARI_PERCENT)) / 100),
  )

  const methods = [standard, simplified, two, three]
  const candidates = methods.filter((m) => m.eligible)
  const cheapest = candidates.reduce((a, b) => (b.totalYen < a.totalYen ? b : a))

  return {
    salesTaxNationalYen: salesTax,
    taxableBaseYen: base10 + base8,
    methods,
    cheapestId: cheapest.id,
  }
}
