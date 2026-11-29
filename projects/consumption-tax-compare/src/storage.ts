import type { TaxInput } from './calc'

const STORAGE_KEY = 'consumption-tax-compare:input:v1'

export function saveInput(input: TaxInput): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(input))
  } catch {
    // ストレージ使用不可でも致命的にしない
  }
}

export function loadInput(): TaxInput | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parseInputFromJsonText(raw) : null
  } catch {
    return null
  }
}

export function inputToJsonBlob(input: TaxInput): Blob {
  return new Blob([JSON.stringify(input, null, 2)], { type: 'application/json;charset=utf-8' })
}

/** JSON を検証して TaxInput にする。不正なら Error。先頭BOMは除去する。 */
export function parseInputFromJsonText(text: string): TaxInput {
  const parsed = JSON.parse(text.replace(/^﻿/, ''))
  const num = (k: string) => {
    if (typeof parsed[k] !== 'number') throw new Error(`インポートしたファイルの形式が不正です（${k} が数値ではありません）。`)
    return parsed[k] as number
  }
  if (!Array.isArray(parsed.sales)) throw new Error('インポートしたファイルの形式が不正です（sales が配列ではありません）。')
  const sales = parsed.sales.map((s: Record<string, unknown>) => {
    if (
      typeof s.amountYen !== 'number' ||
      ![1, 2, 3, 4, 5, 6].includes(s.category as number) ||
      ![8, 10].includes(s.rate as number)
    ) {
      throw new Error('インポートしたファイルの形式が不正です（sales の行が不正です）。')
    }
    return { category: s.category, rate: s.rate, amountYen: s.amountYen }
  })
  return {
    year: num('year'),
    sales,
    purchase10Yen: num('purchase10Yen'),
    purchase8Yen: num('purchase8Yen'),
    baseTaxableSalesYen: num('baseTaxableSalesYen'),
    becameTaxableByInvoice: parsed.becameTaxableByInvoice === true,
  } as TaxInput
}
