export type Rounding = 'floor' | 'round' | 'ceil'
export type TaxRate = 10 | 8

export interface LineItem {
  description: string
  quantity: number
  unitPriceYen: number
  taxRate: TaxRate
}

export interface RateGroup {
  rate: TaxRate
  subtotalYen: number
  taxYen: number
}

export interface InvoiceTotals {
  lineAmounts: number[]
  groups: RateGroup[]
  subtotalYen: number
  taxYen: number
  totalYen: number
  withholdingYen: number
  payableYen: number
}

export const MAX_AMOUNT_YEN = 10_000_000_000

export function applyRounding(value: number, mode: Rounding): number {
  // 浮動小数点誤差（例: 1.1*100=110.00000000000001）で端数処理が1円ずれるのを避ける
  const v = Math.round(value * 1e6) / 1e6
  if (mode === 'floor') return Math.floor(v)
  if (mode === 'ceil') return Math.ceil(v)
  return Math.round(v)
}

/** 税率ごとに1回だけ端数処理を行う（適格請求書の端数処理ルール）。 */
export function computeTotals(
  items: LineItem[],
  rounding: Rounding,
  withholding: boolean,
): InvoiceTotals {
  const lineAmounts = items.map((it) => applyRounding(it.quantity * it.unitPriceYen, rounding))
  const groups: RateGroup[] = []
  for (const rate of [10, 8] as TaxRate[]) {
    let subtotal = 0
    items.forEach((it, i) => {
      if (it.taxRate === rate) subtotal += lineAmounts[i]
    })
    const has = items.some((it) => it.taxRate === rate)
    if (has) {
      groups.push({ rate, subtotalYen: subtotal, taxYen: applyRounding((subtotal * rate) / 100, rounding) })
    }
  }
  const subtotalYen = groups.reduce((a, g) => a + g.subtotalYen, 0)
  const taxYen = groups.reduce((a, g) => a + g.taxYen, 0)
  const totalYen = subtotalYen + taxYen
  const withholdingYen = withholding ? computeWithholding(subtotalYen) : 0
  return {
    lineAmounts,
    groups,
    subtotalYen,
    taxYen,
    totalYen,
    withholdingYen,
    payableYen: totalYen - withholdingYen,
  }
}

/**
 * 報酬・料金等に対する源泉徴収税額の目安（所得税＋復興特別所得税）。
 * 100万円以下: 10.21% / 超過分: 20.42%。円未満切り捨て。
 * 税抜の支払金額を基準とする簡易計算であり、適用可否は専門家・税務署に確認すること。
 */
export function computeWithholding(baseYen: number): number {
  if (baseYen <= 0) return 0
  if (baseYen <= 1_000_000) return Math.floor((baseYen * 1021) / 10000)
  return 102_100 + Math.floor(((baseYen - 1_000_000) * 2042) / 10000)
}

export function validateItems(items: LineItem[]): string[] {
  const errors: string[] = []
  if (items.length === 0) errors.push('明細を1行以上入力してください。')
  items.forEach((it, i) => {
    const n = i + 1
    if (!Number.isFinite(it.quantity) || it.quantity < 0)
      errors.push(`明細${n}: 数量は0以上の数値で入力してください。`)
    if (!Number.isFinite(it.unitPriceYen) || it.unitPriceYen < 0)
      errors.push(`明細${n}: 単価は0以上の数値で入力してください。`)
    else if (it.unitPriceYen * (Number.isFinite(it.quantity) ? it.quantity : 0) > MAX_AMOUNT_YEN)
      errors.push(`明細${n}: 金額が大きすぎます（上限${MAX_AMOUNT_YEN.toLocaleString('ja-JP')}円）。`)
  })
  return errors
}
