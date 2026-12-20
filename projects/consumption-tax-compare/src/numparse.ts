/** 全角数字・全角カンマ・円記号・空白を許容して金額を数値化する。不正なら NaN。 */
export function parseYen(raw: string): number {
  const half = raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[，、,\s　円¥￥]/g, '')
    .replace(/[－−ー‐]/g, '-')
  if (half === '') return 0
  if (!/^-?\d+$/.test(half)) return NaN
  return Number(half)
}

export function formatYen(value: number): string {
  return Math.round(value).toLocaleString('ja-JP') + '円'
}

/** 納付額の表示用。マイナスは還付見込として表示する。 */
export function formatPayable(value: number): string {
  return value < 0 ? `還付見込 ${formatYen(-value)}` : formatYen(value)
}
