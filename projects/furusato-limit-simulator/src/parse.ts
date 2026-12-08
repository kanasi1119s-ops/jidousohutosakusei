// 全角数字・カンマ・「万」「円」を含む入力を数値に変換する。解釈できなければ NaN。
export function parseNumberText(raw: string): number {
  let s = raw
    .normalize('NFKC')
    .replace(/[,\s、，円¥￥]/g, '')
  if (s === '') return NaN
  let mult = 1
  if (s.endsWith('万')) {
    mult = 10_000
    s = s.slice(0, -1)
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN
  // 「万」なしの小数は丸めずそのまま返す（人数欄の 1.5 を黙って 2 にしないため。検証側で拒否する）
  return mult === 1 ? Number(s) : Math.round(Number(s) * mult)
}
