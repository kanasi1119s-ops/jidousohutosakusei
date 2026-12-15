import { describe, expect, it } from 'vitest'
import { buildItemsCsv, parseCsvRows, parseItemsCsv, safeFileName } from './csv'
import { emptyDoc, emptyItem } from './storage'

describe('CSV出力', () => {
  it('先頭にBOMがあり、日本語ヘッダーを含む', () => {
    const d = emptyDoc()
    d.items = [{ ...emptyItem(), name: 'ウェブサイト制作, 保守', qty: '1', unitPrice: '10000' }]
    const csv = buildItemsCsv(d)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('書類種別,書類番号,発行日,品名')
    expect(csv).toContain('"ウェブサイト制作, 保守"')
    expect(csv.endsWith('\r\n')).toBe(true)
  })
  it('数式として解釈される先頭文字を無害化する', () => {
    const d = emptyDoc()
    d.items = [{ ...emptyItem(), name: '=1+1', qty: '1', unitPrice: '100' }]
    expect(buildItemsCsv(d)).toContain("'=1+1")
  })
})

describe('CSV取り込み', () => {
  it('BOMを除去し、出力したCSVを往復できる', () => {
    const d = emptyDoc()
    d.items = [
      { ...emptyItem(), name: '品目A', qty: '2', unitPrice: '1500', taxRate: '8' },
      { ...emptyItem(), name: '値引き "特別"', qty: '1', unitPrice: '-300', taxRate: '10' },
    ]
    const items = parseItemsCsv(buildItemsCsv(d))
    expect(items.map((i) => [i.name, i.qty, i.unitPrice, i.taxRate])).toEqual([
      ['品目A', '2', '1500', '8'],
      ['値引き "特別"', '1', '-300', '10'],
    ])
  })
  it('簡易形式（品名,数量,単価,税率）も読める', () => {
    const items = parseItemsCsv('品名,数量,単価,税率\r\nA,1,100,10\r\nB,2,200,0\r\n')
    expect(items.length).toBe(2)
    expect(items[1].taxRate).toBe('0')
  })
  it('空CSVはエラー', () => {
    expect(() => parseItemsCsv('')).toThrow()
  })
  it('引用符内の改行を扱える', () => {
    expect(parseCsvRows('a,"b\nc",d\n')).toEqual([['a', 'b\nc', 'd']])
  })
})

describe('ファイル名', () => {
  it('英数字のみになり日本語を含まない', () => {
    const d = emptyDoc()
    d.number = '請求-2026/001'
    d.issueDate = '2026-12-15'
    const name = safeFileName(d, 'csv')
    expect(name).toMatch(/^[A-Za-z0-9_.-]+$/)
    expect(name).toBe('invoice-2026-12-15-2026001.csv')
  })
})
