export type DonationMethod = 'onestop' | 'tax-return'

export interface Donation {
  id: string
  date: string // YYYY-MM-DD
  municipality: string
  amountYen: number
  method: DonationMethod
}

export const ONESTOP_MAX_MUNICIPALITIES = 5

export function validateDonation(d: Omit<Donation, 'id'>): string[] {
  const errors: string[] = []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || Number.isNaN(Date.parse(d.date))) {
    errors.push('寄附日は YYYY-MM-DD 形式の正しい日付で入力してください。')
  }
  if (d.municipality.trim() === '') errors.push('自治体名を入力してください。')
  if (!Number.isFinite(d.amountYen) || d.amountYen < 1 || !Number.isInteger(d.amountYen)) {
    errors.push('寄附金額は1円以上の整数で入力してください。')
  }
  return errors
}

export function donationsOfYear(list: Donation[], year: number): Donation[] {
  return list.filter((d) => d.date.startsWith(String(year) + '-'))
}

export function totalAmount(list: Donation[]): number {
  return list.reduce((sum, d) => sum + d.amountYen, 0)
}

/** ワンストップ特例の対象となる寄附先の自治体数（同一自治体への複数回は1と数える） */
export function onestopMunicipalityCount(list: Donation[]): number {
  return new Set(list.filter((d) => d.method === 'onestop').map((d) => d.municipality.trim())).size
}

/** 年末（12/31）までの残り日数（当日を含まない。年を過ぎていれば0） */
export function daysUntilYearEnd(today: Date, year: number): number {
  const end = Date.UTC(year, 11, 31)
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.max(0, Math.round((end - now) / 86_400_000))
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
