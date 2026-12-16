import { describe, expect, it } from 'vitest'
import { calcTotals } from './calc'
import { buildItemsCsv, safeFileName } from './csv'
import type { Invoice } from './types'

const inv = (name: string): Invoice => ({
  id: 'a', title: '請求書', number: 'N', issueDate: '', dueDate: '', clientName: '', notes: '',
  rounding: 'floor', withholding: false, updatedAt: '',
  items: [{ name, qty: 2, unit: '個', unitPrice: 500, taxRate: 10 }],
})

describe('buildItemsCsv', () => {
  it('先頭にBOM、日本語ヘッダー、CRLF', () => {
    const i = inv('設計費')
    const csv = buildItemsCsv(i, calcTotals(i))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('品名,数量,単位')
    expect(csv).toContain('合計(税込),,,,,1100')
    expect(csv).toContain('\r\n')
  })
  it('カンマ・引用符のエスケープと数式インジェクション対策', () => {
    const i = inv('A,"B"')
    expect(buildItemsCsv(i, calcTotals(i))).toContain('"A,""B"""')
    const j = inv('=cmd')
    expect(buildItemsCsv(j, calcTotals(j))).toContain("'=cmd")
  })
  it('ファイル名は英数字のみ', () => {
    expect(safeFileName('invoice-items', 'csv', new Date(2026, 11, 16))).toBe('invoice-items-2026-12-16.csv')
  })
})
