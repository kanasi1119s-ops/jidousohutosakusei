import { ONE_STOP_MAX_MUNICIPALITIES } from './thresholds'

export interface Donation {
  id: string
  /** YYYY-MM-DD */
  date: string
  municipality: string
  amountYen: number
  oneStop: boolean
}

export interface LedgerSummary {
  year: number
  totalYen: number
  count: number
  remainingYen: number | null
  overYen: number | null
  oneStopMunicipalities: number
  oneStopExceeded: boolean
}

export function donationYear(d: Donation): number {
  return Number(d.date.slice(0, 4))
}

export function isValidDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

export function normalizeMunicipality(name: string): string {
  return name.normalize('NFKC').replace(/\s+/g, ' ').trim()
}

export function summarize(donations: Donation[], year: number, limitYen: number | null): LedgerSummary {
  const inYear = donations.filter((d) => donationYear(d) === year)
  const total = inYear.reduce((s, d) => s + d.amountYen, 0)
  const oneStop = new Set(inYear.filter((d) => d.oneStop).map((d) => normalizeMunicipality(d.municipality)))
  return {
    year,
    totalYen: total,
    count: inYear.length,
    remainingYen: limitYen === null ? null : Math.max(0, limitYen - total),
    overYen: limitYen === null ? null : Math.max(0, total - limitYen),
    oneStopMunicipalities: oneStop.size,
    oneStopExceeded: oneStop.size > ONE_STOP_MAX_MUNICIPALITIES,
  }
}

let counter = 0
export function newId(): string {
  counter += 1
  return `${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`
}

export function validateDonation(d: Partial<Donation>): string | null {
  if (!d.date || !isValidDate(d.date)) return '日付は YYYY-MM-DD 形式の実在する日付で入力してください。'
  if (!d.municipality || normalizeMunicipality(d.municipality) === '') return '自治体名を入力してください。'
  if (d.municipality.length > 60) return '自治体名は60文字以内で入力してください。'
  if (typeof d.amountYen !== 'number' || !Number.isSafeInteger(d.amountYen) || d.amountYen < 1000) {
    return '寄附金額は1,000円以上の整数で入力してください。'
  }
  if (d.amountYen > 100_000_000) return '寄附金額が大きすぎます（1億円以下）。'
  return null
}

/** 既存記録と完全に同じ内容の行は（個数を考慮して）取り込まない。再読込による二重登録を防ぐ */
export function mergeDonations(existing: Donation[], imported: Donation[]): { added: Donation[]; skipped: number } {
  const key = (d: Donation) => `${d.date}|${normalizeMunicipality(d.municipality)}|${d.amountYen}|${d.oneStop}`
  const pool = new Map<string, number>()
  for (const d of existing) pool.set(key(d), (pool.get(key(d)) ?? 0) + 1)
  const added: Donation[] = []
  let skipped = 0
  for (const d of imported) {
    const n = pool.get(key(d)) ?? 0
    if (n > 0) {
      pool.set(key(d), n - 1)
      skipped++
    } else added.push(d)
  }
  return { added, skipped }
}
