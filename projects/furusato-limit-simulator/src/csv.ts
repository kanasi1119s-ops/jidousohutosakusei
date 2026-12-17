import type { Donation, LimitResult } from './calc'

const UTF8_BOM = '\uFEFF'

/** CSV数式インジェクション対策（先頭が = + - @ タブ CR の場合は ' を付与）とRFC4180形式のエスケープ */
export function escapeCsvField(value: string): string {
  let v = value
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v
  if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"'
  return v
}

function toCsv(rows: string[][]): string {
  return UTF8_BOM + rows.map((r) => r.map(escapeCsvField).join(',')).join('\r\n') + '\r\n'
}

export function buildResultCsv(r: LimitResult, salaryYen: number): string {
  return toCsv([
    ['項目', '金額(円)または値'],
    ['給与収入', String(salaryYen)],
    ['給与所得控除', String(r.salaryDeductionYen)],
    ['給与所得', String(r.salaryIncomeYen)],
    ['社会保険料' + (r.socialInsuranceEstimated ? '(概算)' : ''), String(r.socialInsuranceYen)],
    ['所得税の課税所得', String(r.incomeTaxTaxableYen)],
    ['所得税率', `${Math.round(r.incomeTaxRate * 100)}%`],
    ['住民税の課税所得', String(r.residentTaxableYen)],
    ['住民税所得割額(調整控除前)', String(r.residentLevyBeforeAdjustYen)],
    ['調整控除', String(r.adjustmentDeductionYen)],
    ['住民税所得割額(控除後)', String(r.residentLevyYen)],
    ['控除上限額の目安', String(r.limitYen)],
    ['余裕を見た目安(90%)', String(r.safeLimitYen)],
  ])
}

export function buildLedgerCsv(entries: Donation[]): string {
  return toCsv([
    ['寄附日', '自治体名', '寄附額(円)', '申請方法', '書類手続き'],
    ...entries.map((e) => [
      e.date,
      e.municipality,
      String(e.amountYen),
      e.method === 'onestop' ? 'ワンストップ特例' : '確定申告',
      e.documentsDone ? '完了' : '未完了',
    ]),
  ])
}

export const csvBlob = (text: string) => new Blob([text], { type: 'text/csv;charset=utf-8' })

export function csvFileName(kind: 'result' | 'ledger', date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `furusato-${kind}-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.csv`
}
