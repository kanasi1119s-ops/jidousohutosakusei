import { describe, it, expect } from 'vitest'
import { buildLedgerCsv, buildResultCsv, escapeCsvField, csvFileName } from './csv'
import { calculateLimit } from './calc'
import { DEFAULT_INPUT, parseAppData } from './storage'

describe('CSV', () => {
  it('BOM付き・CRLF・日本語ヘッダー', () => {
    const t = buildLedgerCsv([])
    expect(t.charCodeAt(0)).toBe(0xfeff)
    expect(t).toContain('寄附日,自治体名,寄附額(円)')
    expect(t.endsWith('\r\n')).toBe(true)
  })
  it('カンマ・引用符・改行をエスケープし、数式を無害化する', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"')
    expect(escapeCsvField('a"b')).toBe('"a""b"')
    expect(escapeCsvField('a\nb')).toBe('"a\nb"')
    expect(escapeCsvField('=1+1')).toBe("'=1+1")
    expect(escapeCsvField('@x')).toBe("'@x")
    expect(escapeCsvField('+81')).toBe("'+81")
  })
  it('結果CSVに上限額が入る', () => {
    expect(buildResultCsv(calculateLimit(DEFAULT_INPUT), 5_000_000)).toContain('控除上限額の目安,57480')
  })
  it('ファイル名は英数字のみ', () => {
    expect(csvFileName('ledger', new Date(2026, 11, 17))).toBe('furusato-ledger-2026-12-17.csv')
  })
})

describe('parseAppData', () => {
  const ok = { version: 1, input: DEFAULT_INPUT, ledger: [] }
  it('正常データとBOM付きを読める', () => {
    expect(parseAppData(JSON.stringify(ok)).input.salaryYen).toBe(5_000_000)
    expect(parseAppData('\uFEFF' + JSON.stringify(ok)).ledger).toEqual([])
  })
  it('不正な形式を拒否する', () => {
    expect(() => parseAppData('null')).toThrow()
    expect(() => parseAppData('{"input":{}}')).toThrow()
    expect(() => parseAppData(JSON.stringify({ ...ok, ledger: [{ date: 'x' }] }))).toThrow()
    expect(() => parseAppData(JSON.stringify({ ...ok, ledger: 5 }))).toThrow()
    expect(() => parseAppData('not json')).toThrow()
  })
  it('台帳の長すぎる自治体名は切り詰める', () => {
    const e = { id: 'a', date: '2026-01-01', municipality: 'あ'.repeat(80), amountYen: 5000, method: 'kakutei' }
    expect(parseAppData(JSON.stringify({ ...ok, ledger: [e] })).ledger[0].municipality.length).toBe(50)
  })
})
