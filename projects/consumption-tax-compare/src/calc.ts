import {
  type Category,
  type Rate,
  DEEMED_PURCHASE_RATE,
  NATIONAL_RATE_PERMILLE,
  LOCAL_TO_NATIONAL_NUM,
  LOCAL_TO_NATIONAL_DEN,
  SIMPLIFIED_LIMIT_YEN,
  SPECIAL_LIMIT_YEN,
  WARI2_LAST_YEAR,
  WARI3_YEARS,
  YEAR_OPTIONS,
} from './thresholds'

export interface SalesRow {
  category: Category
  rate: Rate
  amountYen: number // 税込
}

export interface TaxInput {
  year: number
  sales: SalesRow[]
  purchase10Yen: number // 課税仕入（税込・10%）
  purchase8Yen: number // 課税仕入（税込・軽減8%）
  baseTaxableSalesYen: number // 基準期間（前々年）の課税売上高（税抜）
  becameTaxableByInvoice: boolean // 免税事業者がインボイス登録で課税事業者になったか
}

export type MethodId = 'honsoku' | 'kani' | 'wari2' | 'wari3' | 'menzei'

export interface MethodResult {
  id: MethodId
  label: string
  eligible: boolean
  reason: string // 適用できない理由 / 注意
  nationalYen: number
  localYen: number
  totalYen: number // 納付（正）／還付（負）
}

export interface CompareResult {
  methods: MethodResult[]
  recommended: MethodId | null
  salesTaxNationalYen: number
}

export const METHOD_LABELS: Record<MethodId, string> = {
  honsoku: '本則課税',
  kani: '簡易課税',
  wari2: '2割特例',
  wari3: '3割特例',
  menzei: '免税事業者のまま（参考）',
}

const MAX_YEN = 1e12

export function validateInput(input: TaxInput): string[] {
  const errors: string[] = []
  const isAmt = (n: number) => Number.isFinite(n) && n >= 0 && n <= MAX_YEN
  if (!(YEAR_OPTIONS as readonly number[]).includes(input.year)) errors.push('申告年が範囲外です。')
  if (input.sales.length === 0) errors.push('売上を1行以上入力してください。')
  if (input.sales.some((s) => !isAmt(s.amountYen))) {
    errors.push('売上金額は0以上1兆円以下の数値で入力してください。')
  }
  if (!isAmt(input.purchase10Yen) || !isAmt(input.purchase8Yen)) {
    errors.push('課税仕入の金額は0以上1兆円以下の数値で入力してください。')
  }
  if (!isAmt(input.baseTaxableSalesYen)) {
    errors.push('基準期間の課税売上高は0以上1兆円以下の数値で入力してください。')
  }
  return errors
}

/** 全角数字・カンマ・円記号を許容して数値化。空文字は0、解釈不能は NaN。 */
export function parseAmount(raw: string): number {
  const s = raw.normalize('NFKC').replace(/[,\s円¥]/g, '')
  if (s === '') return 0
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN
  return Number(s)
}

const floorN = (x: number) => Math.floor(x + 1e-9)
const floor100 = (x: number) => Math.floor(x / 100) * 100

function splitLocal(nationalYen: number): { nat: number; loc: number } {
  if (nationalYen >= 0) {
    const nat = floor100(nationalYen)
    const loc = floor100((nat * LOCAL_TO_NATIONAL_NUM) / LOCAL_TO_NATIONAL_DEN)
    return { nat, loc }
  }
  const nat = Math.trunc(nationalYen)
  return { nat, loc: Math.trunc((nat * LOCAL_TO_NATIONAL_NUM) / LOCAL_TO_NATIONAL_DEN) }
}

function nationalTaxOfGross(grossYen: number, rate: Rate): number {
  // 税込金額 × (国税率% / (100 + 税率%))。国税率は 7.8% / 6.24%。
  return (grossYen * (NATIONAL_RATE_PERMILLE[rate] / 10)) / (100 + rate)
}

/** 売上に係る消費税額（国税分）。課税標準額は税率ごとに千円未満切捨て。 */
export function salesTaxNational(sales: SalesRow[]): number {
  const gross: Record<Rate, number> = { 10: 0, 8: 0 }
  for (const s of sales) gross[s.rate] += s.amountYen
  const base10 = Math.floor(floorN((gross[10] * 100) / 110) / 1000) * 1000
  const base8 = Math.floor(floorN((gross[8] * 100) / 108) / 1000) * 1000
  return floorN((base10 * 78 + base8 * 62.4) / 1000)
}

function purchaseTaxNational(p10: number, p8: number): number {
  return floorN(((p10 * 100) / 110) * 0.078 + ((p8 * 100) / 108) * 0.0624)
}

function deemedDeduction(sales: SalesRow[], salesNat: number): number {
  let sum = 0
  let weighted = 0
  for (const s of sales) {
    const tax = nationalTaxOfGross(s.amountYen, s.rate)
    sum += tax
    weighted += tax * DEEMED_PURCHASE_RATE[s.category]
  }
  if (sum <= 0) return 0
  return floorN(salesNat * (weighted / sum))
}

export function compare(input: TaxInput): CompareResult {
  const salesNat = salesTaxNational(input.sales)
  const purNat = purchaseTaxNational(input.purchase10Yen, input.purchase8Yen)
  const base = input.baseTaxableSalesYen
  const mk = (
    id: MethodId,
    eligible: boolean,
    reason: string,
    natRaw: number,
  ): MethodResult => {
    const { nat, loc } = splitLocal(natRaw)
    return {
      id,
      label: METHOD_LABELS[id],
      eligible,
      reason,
      nationalYen: nat,
      localYen: loc,
      totalYen: nat + loc,
    }
  }

  const honsoku = mk('honsoku', true, '売上の消費税から実際の課税仕入の消費税を差し引きます（還付の可能性あり）。', salesNat - purNat)

  const kaniOk = base <= SIMPLIFIED_LIMIT_YEN
  const kani = mk(
    'kani',
    kaniOk,
    kaniOk
      ? `事前に「簡易課税制度選択届出書」の提出が必要です（${input.year - 1}年12月31日まで）。原則2年間継続・還付なし。`
      : '基準期間の課税売上高が5,000万円を超えるため選択できません。',
    salesNat - deemedDeduction(input.sales, salesNat),
  )

  const specialBase = base <= SPECIAL_LIMIT_YEN
  const wari2Ok = input.year <= WARI2_LAST_YEAR && input.becameTaxableByInvoice && specialBase
  const wari2 = mk(
    'wari2',
    wari2Ok,
    wari2Ok
      ? '売上の消費税の20%を納付。届出不要（申告書に記載）。個人は令和8年（2026年）分が最後。'
      : input.year > WARI2_LAST_YEAR
        ? '個人事業者の2割特例は2026年分で終了しています。'
        : !input.becameTaxableByInvoice
          ? 'インボイス登録を機に課税事業者となった方が対象です。'
          : '基準期間の課税売上高が1,000万円を超えるため対象外です。',
    salesNat * 0.2,
  )

  const wari3Ok = WARI3_YEARS.includes(input.year) && input.becameTaxableByInvoice && specialBase
  const wari3 = mk(
    'wari3',
    wari3Ok,
    wari3Ok
      ? '売上の消費税の30%を納付。2027・2028年分の個人事業者向け措置（要件は国税庁で要確認）。'
      : !WARI3_YEARS.includes(input.year)
        ? '3割特例の対象は2027年分・2028年分のみです。'
        : !input.becameTaxableByInvoice
          ? 'インボイス登録を機に課税事業者となった方が対象とされています。'
          : '基準期間の課税売上高が1,000万円を超えるため対象外です。',
    salesNat * 0.3,
  )

  const menzeiOk = specialBase
  const menzei = mk(
    'menzei',
    menzeiOk,
    menzeiOk
      ? 'インボイスに登録しない場合の参考値です（取引先への影響は別途検討）。'
      : '基準期間の課税売上高が1,000万円を超えるため課税事業者です。',
    0,
  )

  const methods = [honsoku, kani, wari2, wari3, menzei]
  const candidates = [honsoku, kani, wari2, wari3].filter((m) => m.eligible)
  let recommended: MethodId | null = null
  let best = Infinity
  for (const m of candidates) {
    if (m.totalYen < best) {
      best = m.totalYen
      recommended = m.id
    }
  }
  return { methods, recommended, salesTaxNationalYen: salesNat }
}

/** 簡易課税の届出期限（申告年の前年12月31日）までの残り日数。過ぎていれば負数。 */
export function daysUntilKaniDeadline(year: number, today: Date): number {
  const deadline = new Date(year - 1, 11, 31)
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((deadline.getTime() - t.getTime()) / 86_400_000)
}
