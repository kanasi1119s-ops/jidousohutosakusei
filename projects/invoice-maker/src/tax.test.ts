import { describe, expect, it } from 'vitest'
import { calcInvoice, isValidRegistrationNumber, lineAmount, parseNumberInput, roundDiv, type LineItem } from './tax'

const item = (qty: number, unitPrice: number, rate: 10 | 8 | 0): LineItem => ({ id: 'x', description: '', qty, unitPrice, rate })

describe('roundDiv', () => {
  it('切り捨て・四捨五入・切り上げ', () => {
    expect(roundDiv(15, 10, 'floor')).toBe(1)
    expect(roundDiv(15, 10, 'round')).toBe(2)
    expect(roundDiv(14, 10, 'round')).toBe(1)
    expect(roundDiv(11, 10, 'ceil')).toBe(2)
  })
  it('負数は絶対値で処理して符号を保つ', () => {
    expect(roundDiv(-15, 10, 'floor')).toBe(-1)
    expect(roundDiv(-15, 10, 'round')).toBe(-2)
  })
})

describe('calcInvoice（税抜入力）', () => {
  it('税率ごとに合計してから1回だけ端数処理する', () => {
    // 行ごとに税を計算すると 33円×3=99円ではなく合計に対し一括で計算する
    const t = calcInvoice([item(1, 333, 10), item(1, 333, 10), item(1, 333, 10)], 'exclusive', 'floor')
    expect(t.byRate).toHaveLength(1)
    expect(t.byRate[0]).toEqual({ rate: 10, subtotal: 999, tax: 99, total: 1098 })
  })
  it('10%と8%と非課税を分けて集計する', () => {
    const t = calcInvoice([item(2, 1000, 10), item(1, 500, 8), item(1, 300, 0)], 'exclusive', 'floor')
    expect(t.byRate.map((r) => [r.rate, r.subtotal, r.tax])).toEqual([[10, 2000, 200], [8, 500, 40], [0, 300, 0]])
    expect(t.total).toBe(2000 + 200 + 500 + 40 + 300)
  })
  it('数量が小数でも誤差が出ない', () => {
    expect(lineAmount({ qty: 0.1, unitPrice: 30 }, 'floor')).toBe(3)
    expect(lineAmount({ qty: 1.005, unitPrice: 1000 }, 'floor')).toBe(1005)
  })
  it('値引き行（負の単価）を扱える', () => {
    const t = calcInvoice([item(1, 10000, 10), item(1, -1000, 10)], 'exclusive', 'floor')
    expect(t.byRate[0]).toEqual({ rate: 10, subtotal: 9000, tax: 900, total: 9900 })
  })
  it('明細が空なら全て0', () => {
    const t = calcInvoice([], 'exclusive', 'floor')
    expect(t.total).toBe(0)
    expect(t.byRate).toEqual([])
  })
})

describe('calcInvoice（税込入力）', () => {
  it('税込合計から税額を逆算する', () => {
    const t = calcInvoice([item(1, 1100, 10)], 'inclusive', 'floor')
    expect(t.byRate[0]).toEqual({ rate: 10, subtotal: 1000, tax: 100, total: 1100 })
  })
  it('8%税込の端数処理', () => {
    const t = calcInvoice([item(1, 1000, 8)], 'inclusive', 'floor')
    // 1000*8/108 = 74.07 -> 74
    expect(t.byRate[0]).toEqual({ rate: 8, subtotal: 926, tax: 74, total: 1000 })
    const r = calcInvoice([item(1, 1000, 8)], 'inclusive', 'ceil')
    expect(r.byRate[0].tax).toBe(75)
  })
})

describe('入力の正規化', () => {
  it('全角数字・カンマ・円記号を数値化する', () => {
    expect(parseNumberInput('１，２３４')).toBe(1234)
    expect(parseNumberInput('¥5,000円')).toBe(5000)
    expect(parseNumberInput('−300')).toBe(-300)
    expect(parseNumberInput('１．５')).toBe(1.5)
  })
  it('数値でない入力は NaN', () => {
    expect(parseNumberInput('')).toBeNaN()
    expect(parseNumberInput('abc')).toBeNaN()
    expect(parseNumberInput('1e5')).toBeNaN()
  })
  it('登録番号の形式検査（全角・ハイフン許容）', () => {
    expect(isValidRegistrationNumber('T1234567890123')).toBe(true)
    expect(isValidRegistrationNumber('Ｔ１２３４５６７８９０１２３')).toBe(true)
    expect(isValidRegistrationNumber('t-1234-5678-90123')).toBe(true)
    expect(isValidRegistrationNumber('T123')).toBe(false)
    expect(isValidRegistrationNumber('1234567890123')).toBe(false)
  })
})

describe('入力上限', () => {
  it('上限値でも安全整数の範囲で正確に計算できる', () => {
    const items = Array.from({ length: 100 }, () => item(9999, 9_999_999, 10))
    const t = calcInvoice(items, 'exclusive', 'floor')
    expect(Number.isSafeInteger(t.total)).toBe(true)
    expect(t.byRate[0].subtotal).toBe(100 * 9999 * 9_999_999)
    expect(t.byRate[0].tax).toBe(Math.floor((100 * 9999 * 9_999_999) / 10))
  })
})
