export const TARGET_YEAR = 2026
/** 寄附の年内決済の期限（基準日: 2026-12-03 時点の一般的な案内） */
export const YEAR_END_DEADLINE = '2026-12-31'
/** ワンストップ特例の申請書提出期限の目安（自治体により異なる場合あり） */
export const ONESTOP_DEADLINE = '2027-01-10'
export const ONESTOP_MAX_MUNICIPALITIES = 5

export interface Donation {
  id: string
  /** YYYY-MM-DD */
  date: string
  municipality: string
  amountYen: number
  note: string
  /** ワンストップ特例の申請書を送付済み */
  oneStopSent: boolean
}

export interface DonationSummary {
  /** 対象年(TARGET_YEAR)の寄附額合計 */
  totalYen: number
  /** 対象年の寄附先自治体数（名称の重複を除く） */
  municipalityCount: number
  /** 対象年外の日付の件数（集計から除外） */
  otherYearCount: number
  /** 上限に対する残り（上限未設定時は null） */
  remainingYen: number | null
  overLimit: boolean
  /** ワンストップ特例の対象自治体数が5を超えているか（超えると確定申告が必要） */
  exceedsOneStop: boolean
  /** ワンストップ未送付の自治体数 */
  oneStopPendingCount: number
}

export function isValidDateText(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function normalizeName(name: string): string {
  return name.normalize('NFKC').replace(/\s+/g, '').trim()
}

export function validateDonation(d: Pick<Donation, 'date' | 'municipality' | 'amountYen'>): string[] {
  const errors: string[] = []
  if (!isValidDateText(d.date)) errors.push('寄附日は YYYY-MM-DD の形式で正しい日付を入力してください。')
  if (normalizeName(d.municipality) === '') errors.push('寄附先の自治体名を入力してください。')
  if (d.municipality.length > 60) errors.push('自治体名は60文字以内で入力してください。')
  if (!Number.isInteger(d.amountYen) || d.amountYen <= 0) errors.push('寄附額は1円以上の整数で入力してください。')
  else if (d.amountYen > 1_000_000_000) errors.push('寄附額が大きすぎます。')
  return errors
}

export function summarize(donations: Donation[], limitYen: number | null): DonationSummary {
  const inYear = donations.filter((d) => d.date.startsWith(`${TARGET_YEAR}-`))
  const total = inYear.reduce((s, d) => s + d.amountYen, 0)
  const names = new Map<string, boolean>() // 正規化名 -> 全件送付済みか
  for (const d of inYear) {
    const k = normalizeName(d.municipality)
    names.set(k, (names.get(k) ?? true) && d.oneStopSent)
  }
  let pending = 0
  for (const sent of names.values()) if (!sent) pending++
  return {
    totalYen: total,
    municipalityCount: names.size,
    otherYearCount: donations.length - inYear.length,
    remainingYen: limitYen === null ? null : limitYen - total,
    overLimit: limitYen !== null && total > limitYen,
    exceedsOneStop: names.size > ONESTOP_MAX_MUNICIPALITIES,
    oneStopPendingCount: pending,
  }
}

/** ローカル日付での日数差（target - now）。当日は 0、過ぎていれば負。 */
export function daysUntil(now: Date, target: string): number {
  const [y, m, d] = target.split('-').map(Number)
  const a = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const b = Date.UTC(y, m - 1, d)
  return Math.round((b - a) / 86_400_000)
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
