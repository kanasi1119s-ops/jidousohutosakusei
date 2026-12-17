import type { Donation, DonationMethod, TaxInput } from './calc'

const STORAGE_KEY = 'furusato-limit-simulator:data:v1'

export interface AppData {
  version: 1
  input: TaxInput
  ledger: Donation[]
}

export const DEFAULT_INPUT: TaxInput = {
  salaryYen: 5_000_000,
  socialInsuranceYen: null,
  spouse: false,
  generalDependents: 0,
  specificDependents: 0,
  elderlyDependents: 0,
  otherDeductionYen: 0,
  residentTaxCreditYen: 0,
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 外部（localStorage / インポートファイル）由来の値を厳密に検証して AppData に変換する */
export function parseAppData(text: string): AppData {
  const raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  if (typeof raw !== 'object' || raw === null) throw new Error('ファイルの形式が不正です。')
  const i = raw.input
  if (typeof i !== 'object' || i === null) throw new Error('ファイルの形式が不正です（input がありません）。')
  for (const k of ['salaryYen', 'generalDependents', 'specificDependents', 'elderlyDependents', 'otherDeductionYen', 'residentTaxCreditYen']) {
    if (!num(i[k])) throw new Error(`ファイルの形式が不正です（${k} が数値ではありません）。`)
  }
  if (i.socialInsuranceYen !== null && !num(i.socialInsuranceYen)) throw new Error('ファイルの形式が不正です（socialInsuranceYen）。')
  if (typeof i.spouse !== 'boolean') throw new Error('ファイルの形式が不正です（spouse）。')
  const ledgerRaw: unknown = raw.ledger ?? []
  if (!Array.isArray(ledgerRaw)) throw new Error('ファイルの形式が不正です（ledger）。')
  const ledger: Donation[] = ledgerRaw.map((e, idx) => {
    if (typeof e !== 'object' || e === null) throw new Error(`寄附台帳の${idx + 1}件目が不正です。`)
    const o = e as Record<string, unknown>
    if (typeof o.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.date) || typeof o.municipality !== 'string' ||
        !num(o.amountYen) || (o.method !== 'onestop' && o.method !== 'kakutei'))
      throw new Error(`寄附台帳の${idx + 1}件目が不正です。`)
    return {
      id: typeof o.id === 'string' ? o.id.slice(0, 64) : newId(),
      date: o.date,
      municipality: o.municipality.slice(0, 50),
      amountYen: o.amountYen,
      method: o.method as DonationMethod,
      documentsDone: o.documentsDone === true,
    }
  })
  return {
    version: 1,
    input: {
      salaryYen: i.salaryYen,
      socialInsuranceYen: i.socialInsuranceYen,
      spouse: i.spouse,
      generalDependents: i.generalDependents,
      specificDependents: i.specificDependents,
      elderlyDependents: i.elderlyDependents,
      otherDeductionYen: i.otherDeductionYen,
      residentTaxCreditYen: i.residentTaxCreditYen,
    },
    ledger,
  }
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // ストレージが使えない環境（プライベートモード等）でも致命的にしない
  }
}

export function loadData(): AppData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parseAppData(raw) : null
  } catch {
    return null
  }
}

export function dataToJsonBlob(data: AppData): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function jsonFileName(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `furusato-data-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`
}
