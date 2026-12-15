/** 全角数字・全角記号を半角に寄せ、カンマ・円記号・空白を除去する */
export function normalizeNumberText(raw: string): string {
  return raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[，、,]/g, '')
    .replace(/[．。]/g, '.')
    .replace(/[－−ー‐―]/g, '-')
    .replace(/[¥￥円\s]/g, '')
    .replace(/^\+/, '')
}

export type ParsedNumber = { ok: true; value: number } | { ok: false }

/** 整数のみ許容（単価用） */
export function parseInteger(raw: string): ParsedNumber {
  const t = normalizeNumberText(raw)
  if (!/^-?\d+$/.test(t)) return { ok: false }
  return { ok: true, value: Number(t) }
}

/** 小数点以下2桁までの非負数（数量用）。「センチ単位の整数」で返す（1.5 -> 150） */
export function parseQuantityCenti(raw: string): ParsedNumber {
  const t = normalizeNumberText(raw)
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { ok: false }
  const [i, f = ''] = t.split('.')
  return { ok: true, value: Number(i) * 100 + Number((f + '00').slice(0, 2)) }
}

/** 登録番号を正規化（全角→半角、ハイフン・空白除去、tをT化）。空文字はそのまま空 */
export function normalizeRegistrationNumber(raw: string): string {
  const t = raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[Ｔｔ]/g, 'T')
    .replace(/[\s\-－ー‐]/g, '')
    .replace(/^t/, 'T')
  return t
}

export function isValidRegistrationNumber(normalized: string): boolean {
  return /^T\d{13}$/.test(normalized)
}
