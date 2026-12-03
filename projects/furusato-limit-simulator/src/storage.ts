import { DEFAULT_INPUT, type LimitInput } from './calc'
import { isValidDateText, type Donation, validateDonation, newId } from './donations'
import { stripBom } from './csv'

const KEY = 'furusato-limit-simulator:state:v1'
const APP = 'furusato-limit-simulator'

export interface AppState {
  input: LimitInput
  donations: Donation[]
}

export function defaultState(): AppState {
  return { input: { ...DEFAULT_INPUT }, donations: [] }
}

function num(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/** 未知・不正な形式のデータを安全な AppState に正規化する。致命的な不正は例外。 */
export function sanitizeState(raw: unknown): AppState {
  if (typeof raw !== 'object' || raw === null) throw new Error('ファイルの形式が不正です。')
  const o = raw as Record<string, unknown>
  const i = (typeof o.input === 'object' && o.input !== null ? o.input : {}) as Record<string, unknown>
  const input: LimitInput = {
    salaryYen: num(i.salaryYen, DEFAULT_INPUT.salaryYen),
    socialInsuranceYen: i.socialInsuranceYen === null || i.socialInsuranceYen === undefined ? null : num(i.socialInsuranceYen),
    hasSpouse: i.hasSpouse === true,
    dependentsGeneral: num(i.dependentsGeneral),
    dependentsSpecific: num(i.dependentsSpecific),
    dependentsElderly: num(i.dependentsElderly),
    otherDeductionsYen: num(i.otherDeductionsYen),
    residentTaxCreditYen: num(i.residentTaxCreditYen),
  }
  const list = Array.isArray(o.donations) ? o.donations : []
  const donations: Donation[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const d = item as Record<string, unknown>
    const cand = {
      date: typeof d.date === 'string' ? d.date : '',
      municipality: typeof d.municipality === 'string' ? d.municipality.slice(0, 60) : '',
      amountYen: num(d.amountYen, NaN),
    }
    if (!isValidDateText(cand.date) || validateDonation(cand).length > 0) continue
    donations.push({
      id: typeof d.id === 'string' && d.id ? d.id.slice(0, 40) : newId(),
      ...cand,
      note: typeof d.note === 'string' ? d.note.slice(0, 200) : '',
      oneStopSent: d.oneStopSent === true,
    })
  }
  return { input, donations }
}

export function saveState(s: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* ストレージ不可でも動作継続 */
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultState()
    return sanitizeState(JSON.parse(raw))
  } catch {
    return defaultState()
  }
}

export function stateToJsonText(s: AppState): string {
  return JSON.stringify({ app: APP, version: 1, ...s }, null, 2)
}

export function stateJsonBlob(s: AppState): Blob {
  return new Blob([stateToJsonText(s)], { type: 'application/json;charset=utf-8' })
}

export function parseStateJsonText(text: string): AppState {
  let parsed: unknown
  try {
    parsed = JSON.parse(stripBom(text))
  } catch {
    throw new Error('JSONとして読み込めませんでした。')
  }
  if (typeof parsed !== 'object' || parsed === null || (parsed as Record<string, unknown>).app !== APP) {
    throw new Error('このアプリのバックアップファイルではありません。')
  }
  return sanitizeState(parsed)
}

export function jsonFileName(d: Date = new Date()): string {
  return `furusato-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`
}
