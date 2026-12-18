// 入力の正規化・表示用フォーマット

/** 全角数字・全角記号を半角にし、カンマ・空白を除いて数値化する。不正なら NaN */
export function parseNumber(raw: string): number {
  const half = toHalfWidth(raw).replace(/[,\s円]/g, '')
  if (half === '' || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(half)) return NaN
  return Number(half)
}

export function toHalfWidth(s: string): string {
  return s
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[－−ー‐―]/g, '-')
    .replace(/[．。]/g, '.')
    .replace(/[，、]/g, ',')
    .replace(/＋/g, '+')
    .replace(/\u3000/g, ' ')
}

export function formatYen(n: number): string {
  const sign = n < 0 ? '-' : ''
  return sign + '¥' + Math.abs(n).toLocaleString('en-US')
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 6 })
}

/** 適格請求書発行事業者の登録番号（T + 13桁）に正規化する。不正なら null */
export function normalizeRegistrationNumber(raw: string): string | null {
  const s = toHalfWidth(raw).replace(/[\s-]/g, '').toUpperCase()
  return /^T\d{13}$/.test(s) ? s : null
}

export function formatDateJa(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return ''
  return `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日`
}

export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 翌月末日（支払期限の初期値用） */
export function endOfNextMonthIso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return ''
  const last = new Date(Number(m[1]), Number(m[2]) + 1, 0)
  return todayIso(last)
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
