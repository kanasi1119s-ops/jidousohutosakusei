import type { SimulationResult, SimulatorInput } from './calc'

const UTF8_BOM = '﻿'

function esc(v: string): string {
  return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
}

export function buildResultsCsv(input: SimulatorInput, r: SimulationResult): string {
  const rows: string[][] = [
    ['項目', '値'],
    ['給与収入(円)', String(Math.floor(input.salaryYen))],
    ['社会保険料(円)', String(r.socialInsuranceYen)],
    ['給与所得(円)', String(r.salaryIncomeYen)],
    ['所得税の課税所得(円)', String(r.incomeTaxTaxableYen)],
    ['所得税の税率', `${Math.round(r.incomeTaxRate * 100)}%`],
    ['住民税の課税所得(円)', String(r.residentTaxableYen)],
    ['住民税所得割額(円)', String(r.residentIncomeLevyYen)],
    ['控除上限額の目安(円)', String(r.limitRoundedYen)],
    ['余裕を見た目安(円)', String(r.safeLimitYen)],
    ['寄附済み額(円)', String(Math.floor(input.donatedYen))],
    ['残り枠(円)', String(r.remainingYen)],
    ['自己負担額の目安(円)', String(r.selfBurdenYen)],
  ]
  return UTF8_BOM + rows.map((c) => c.map(esc).join(',')).join('\r\n') + '\r\n'
}

export function buildResultsCsvBlob(input: SimulatorInput, r: SimulationResult): Blob {
  return new Blob([buildResultsCsv(input, r)], { type: 'text/csv;charset=utf-8' })
}

export function csvDownloadFileName(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `furusato-limit-${y}-${m}-${d}.csv`
}
