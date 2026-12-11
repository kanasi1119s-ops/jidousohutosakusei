import type { Donation } from './ledger'
import { isValidDate, normalizeMunicipality } from './ledger'

export type Mode = 'estimate' | 'direct'

export interface AppState {
  mode: Mode
  year: number
  salary: string
  socialInsurance: string
  hasSpouse: boolean
  dependents: string
  specificDependents: string
  otherDeductions: string
  residentTaxDirect: string
  incomeTaxRateDirect: number
  donations: Donation[]
}

const STORAGE_KEY = 'furusato-limit-tracker:state:v1'

export function defaultState(year: number): AppState {
  return {
    mode: 'estimate',
    year,
    salary: '',
    socialInsurance: '',
    hasSpouse: false,
    dependents: '0',
    specificDependents: '0',
    otherDeductions: '0',
    residentTaxDirect: '',
    incomeTaxRateDirect: 0.1,
    donations: [],
  }
}

const RATES = [0.05, 0.1, 0.2, 0.23, 0.33, 0.4, 0.45]

/** 未知の入力（localStorage・JSON読込）を検証して AppState に整える。不正なら例外 */
export function coerceState(raw: unknown, fallbackYear: number): AppState {
  if (typeof raw !== 'object' || raw === null) throw new Error('形式が不正です。')
  const o = raw as Record<string, unknown>
  const base = defaultState(fallbackYear)
  const str = (v: unknown, d: string) => (typeof v === 'string' && v.length <= 30 ? v : d)
  const donationsRaw = Array.isArray(o.donations) ? o.donations : []
  if (donationsRaw.length > 5000) throw new Error('寄付記録が多すぎます（5,000件まで）。')
  const donations: Donation[] = donationsRaw.map((d, i) => {
    const x = d as Record<string, unknown>
    if (
      typeof x?.id !== 'string' ||
      typeof x.date !== 'string' ||
      !isValidDate(x.date) ||
      typeof x.municipality !== 'string' ||
      normalizeMunicipality(x.municipality) === '' ||
      x.municipality.length > 60 ||
      typeof x.amountYen !== 'number' ||
      !Number.isSafeInteger(x.amountYen) ||
      x.amountYen < 1 ||
      typeof x.oneStop !== 'boolean'
    ) {
      throw new Error(`寄付記録 ${i + 1} 件目の形式が不正です。`)
    }
    return { id: x.id, date: x.date, municipality: x.municipality, amountYen: x.amountYen, oneStop: x.oneStop }
  })
  return {
    mode: o.mode === 'direct' ? 'direct' : 'estimate',
    year: typeof o.year === 'number' && o.year >= 2000 && o.year <= 2100 ? Math.floor(o.year) : base.year,
    salary: str(o.salary, base.salary),
    socialInsurance: str(o.socialInsurance, base.socialInsurance),
    hasSpouse: o.hasSpouse === true,
    dependents: str(o.dependents, base.dependents),
    specificDependents: str(o.specificDependents, base.specificDependents),
    otherDeductions: str(o.otherDeductions, base.otherDeductions),
    residentTaxDirect: str(o.residentTaxDirect, base.residentTaxDirect),
    incomeTaxRateDirect: RATES.includes(o.incomeTaxRateDirect as number) ? (o.incomeTaxRateDirect as number) : 0.1,
    donations,
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ストレージが使えない環境（プライベートモード等）でも致命的にしない
  }
}

export function loadState(year: number): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState(year)
    return coerceState(JSON.parse(raw), year)
  } catch {
    return defaultState(year)
  }
}

export function stateToJsonBlob(state: AppState): Blob {
  return new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function parseStateJson(text: string, year: number): AppState {
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  let parsed: unknown
  try {
    parsed = JSON.parse(t)
  } catch {
    throw new Error('JSONとして読み込めませんでした。')
  }
  return coerceState(parsed, year)
}

export function jsonFileName(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `furusato-backup-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`
}
