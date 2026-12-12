// 全角数字・カンマ・円記号を許容して数値化する。不正な場合は NaN。
export function parseNumber(raw: string): number {
  const s = raw
    .normalize('NFKC')
    .replace(/[,\s円¥%]/g, '')
    .replace(/[−ー－]/g, '-')
  if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return NaN
  return Number(s)
}
