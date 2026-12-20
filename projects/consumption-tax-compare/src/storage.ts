import { PERIODS, SIMPLIFIED_CATEGORIES } from './rules'
import type { TaxInput } from './calc'

const STORAGE_KEY = 'consumption-tax-compare:input:v1'

const NUM_KEYS = ['baseSalesYen', 'sales10Yen', 'sales8Yen', 'purchases10Yen', 'purchases8Yen'] as const

/** 不正な形式なら Error を投げる。未知のキーは無視し、必要キーのみ取り出す（プロトタイプ汚染対策）。 */
export function sanitizeInput(parsed: unknown): TaxInput {
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('インポートしたファイルの形式が不正です（オブジェクトではありません）。')
  }
  const o = parsed as Record<string, unknown>
  for (const key of NUM_KEYS) {
    if (typeof o[key] !== 'number' || !Number.isFinite(o[key])) {
      throw new Error(`インポートしたファイルの形式が不正です（${key} が数値ではありません）。`)
    }
  }
  if (typeof o.period !== 'string' || !PERIODS.some((p) => p.id === o.period)) {
    throw new Error('インポートしたファイルの形式が不正です（period が不正です）。')
  }
  if (typeof o.fromExempt !== 'boolean') {
    throw new Error('インポートしたファイルの形式が不正です（fromExempt が真偽値ではありません）。')
  }
  if (!SIMPLIFIED_CATEGORIES.some((c) => c.id === o.simplifiedCategory)) {
    throw new Error('インポートしたファイルの形式が不正です（simplifiedCategory が不正です）。')
  }
  return {
    period: o.period as TaxInput['period'],
    fromExempt: o.fromExempt,
    baseSalesYen: o.baseSalesYen as number,
    sales10Yen: o.sales10Yen as number,
    sales8Yen: o.sales8Yen as number,
    purchases10Yen: o.purchases10Yen as number,
    purchases8Yen: o.purchases8Yen as number,
    simplifiedCategory: o.simplifiedCategory as TaxInput['simplifiedCategory'],
  }
}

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
    if (!raw) return null
    return sanitizeInput(JSON.parse(raw))
  } catch {
    return null
  }
}

export function inputToJsonBlob(input: TaxInput): Blob {
  return new Blob([JSON.stringify(input, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function parseInputFromJsonText(text: string): TaxInput {
  // BOM付きファイルも許容
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  let parsed: unknown
  try {
    parsed = JSON.parse(t)
  } catch {
    throw new Error('インポートしたファイルがJSONとして読み込めません。')
  }
  return sanitizeInput(parsed)
}
