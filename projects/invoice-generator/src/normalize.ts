/** 全角数字・カンマ・円記号などを含む入力を数値へ変換する。変換できなければ NaN。 */
export function parseNumber(input: string): number {
  const s = input
    .normalize('NFKC')
    .replace(/[,\s円¥￥]/g, '')
  if (s === '') return NaN
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN
  return Number(s)
}

/** 登録番号を正規化する（全角→半角、ハイフン・空白除去、先頭の t を T に）。 */
export function normalizeRegistrationNumber(input: string): string {
  return input.normalize('NFKC').replace(/[\s\-‐‑–—ー]/g, '').toUpperCase()
}

/** 適格請求書発行事業者の登録番号形式（T + 数字13桁）か。 */
export function isValidRegistrationNumber(input: string): boolean {
  return /^T\d{13}$/.test(normalizeRegistrationNumber(input))
}

/** ファイル名に使える英数字・ハイフン・アンダースコアのみへ変換する。 */
export function safeFileToken(input: string): string {
  const s = input.normalize('NFKC').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
  return s === '' ? 'invoice' : s.slice(0, 40)
}
