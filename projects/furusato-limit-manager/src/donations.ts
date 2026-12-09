// 寄附の記録（ブラウザ内にのみ保存）と集計

export type Method = 'onestop' | 'kakutei'

export interface Donation {
  id: string
  /** YYYY-MM-DD */
  date: string
  municipality: string
  amountYen: number
  method: Method
}

export const ONESTOP_MAX_MUNICIPALITIES = 5

/** YYYY-MM-DD が実在する日付か（2026-02-30 のような繰り上がり日付は不可） */
export function isValidYmd(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!m) return false
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(y, mo - 1, da))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === da
}

export function validateDonation(d: Omit<Donation, 'id'>): string[] {
  const errors: string[] = []
  if (!isValidYmd(d.date)) errors.push('寄附日を正しく入力してください。')
  if (d.municipality.trim() === '') errors.push('自治体名を入力してください。')
  if (d.municipality.length > 50) errors.push('自治体名は50文字以内で入力してください。')
  if (!Number.isInteger(d.amountYen) || d.amountYen < 1) errors.push('寄附額は1円以上の整数で入力してください。')
  else if (d.amountYen > 100_000_000) errors.push('寄附額が大きすぎます。')
  if (d.method !== 'onestop' && d.method !== 'kakutei') errors.push('申請方法が不正です。')
  return errors
}

/** 全角数字・カンマ・「円」を許容して整数に変換。変換できなければ NaN */
export function parseYen(text: string): number {
  const half = text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，\s円]/g, '')
  if (half === '' || !/^\d+$/.test(half)) return NaN
  return Number(half)
}

export interface Summary {
  totalYen: number
  remainingYen: number
  usedRatio: number
  onestopMunicipalities: number
  onestopOverLimit: boolean
}

export function summarize(donations: Donation[], limitYen: number, year: number): Summary {
  const inYear = donations.filter((d) => d.date.startsWith(`${year}-`))
  const total = inYear.reduce((s, d) => s + d.amountYen, 0)
  const names = new Set(inYear.filter((d) => d.method === 'onestop').map((d) => d.municipality.trim()))
  return {
    totalYen: total,
    remainingYen: limitYen - total,
    usedRatio: limitYen > 0 ? total / limitYen : 0,
    onestopMunicipalities: names.size,
    onestopOverLimit: names.size > ONESTOP_MAX_MUNICIPALITIES,
  }
}

/** 年末(12/31)までの残り日数（当日を含まない）。年が違えば null */
export function daysUntilYearEnd(today: Date): number {
  const end = new Date(today.getFullYear(), 11, 31)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
