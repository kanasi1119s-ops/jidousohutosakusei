import type { LimitInput } from './calc'
import type { Donation } from './donations'

const STORAGE_KEY = 'furusato-limit-planner:state:v1'

export interface AppState {
  version: 1
  year: number
  input: LimitInput
  donations: Donation[]
}

export function defaultInput(): LimitInput {
  return {
    mode: 'estimate',
    residentIncomeTaxYen: 0,
    incomeTaxRatePercent: 10,
    salaryYen: 5_000_000,
    socialInsuranceYen: 0,
    hasSpouse: false,
    generalDependents: 0,
    specificDependents: 0,
    otherDeductionYen: 0,
    residentTaxCreditYen: 0,
  }
}

const NUM_KEYS: (keyof LimitInput)[] = [
  'residentIncomeTaxYen',
  'incomeTaxRatePercent',
  'salaryYen',
  'socialInsuranceYen',
  'generalDependents',
  'specificDependents',
  'otherDeductionYen',
  'residentTaxCreditYen',
]

/** 外部から読み込んだ値（localStorage / インポートJSON）を検証し、安全な AppState に整える */
export function parseState(raw: unknown): AppState {
  if (typeof raw !== 'object' || raw === null) throw new Error('インポートしたファイルの形式が不正です。')
  const o = raw as Record<string, unknown>
  const inp = (o.input ?? {}) as Record<string, unknown>
  const base = defaultInput()
  const input: LimitInput = { ...base }
  if (inp.mode === 'estimate' || inp.mode === 'exact') input.mode = inp.mode
  for (const k of NUM_KEYS) {
    const v = inp[k]
    if (v !== undefined) {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        throw new Error(`インポートしたファイルの形式が不正です（${k} が数値ではありません）。`)
      }
      ;(input as unknown as Record<string, number>)[k] = v
    }
  }
  if (typeof inp.hasSpouse === 'boolean') input.hasSpouse = inp.hasSpouse

  const list = Array.isArray(o.donations) ? o.donations : []
  const donations: Donation[] = list.map((item, i) => {
    const d = item as Record<string, unknown>
    if (
      typeof d?.date !== 'string' ||
      typeof d.municipality !== 'string' ||
      typeof d.amountYen !== 'number' ||
      !Number.isFinite(d.amountYen)
    ) {
      throw new Error(`インポートしたファイルの寄附記録 ${i + 1} 件目の形式が不正です。`)
    }
    return {
      id: typeof d.id === 'string' ? d.id : `import-${i}`,
      date: d.date,
      municipality: d.municipality,
      amountYen: d.amountYen,
      method: d.method === 'tax-return' ? 'tax-return' : 'onestop',
    }
  })
  const year = typeof o.year === 'number' && Number.isInteger(o.year) ? o.year : new Date().getFullYear()
  return { version: 1, year, input, donations }
}

export function parseStateFromJsonText(text: string): AppState {
  const cleaned = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    throw new Error('インポートしたファイルがJSONとして読み込めません。')
  }
  return parseState(parsed)
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ストレージが使えなくても致命的にしない
  }
}

export function loadState(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return parseState(JSON.parse(raw))
  } catch {
    return null
  }
}

export function stateToJsonBlob(state: AppState): Blob {
  return new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' })
}
