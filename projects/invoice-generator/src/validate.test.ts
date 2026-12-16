import { describe, expect, it } from 'vitest'
import { isValidRegistrationNumber, parseImport, parseNumber } from './validate'

describe('parseNumber', () => {
  it('全角数字・カンマを受け付ける', () => {
    expect(parseNumber('１２，３４５')).toBe(12345)
    expect(parseNumber('１.５')).toBe(1.5)
    expect(parseNumber('12.')).toBe(12) // 入力途中の小数点で0円に揺れない
  })
  it('不正値はnull', () => {
    expect(parseNumber('abc')).toBeNull()
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('1e5')).toBeNull()
  })
})

describe('isValidRegistrationNumber', () => {
  it('T+13桁', () => {
    expect(isValidRegistrationNumber('T1234567890123')).toBe(true)
    expect(isValidRegistrationNumber('Ｔ１２３４５６７８９０１２３')).toBe(true)
    expect(isValidRegistrationNumber('')).toBe(true)
    expect(isValidRegistrationNumber('T123')).toBe(false)
    expect(isValidRegistrationNumber('1234567890123')).toBe(false)
  })
})

describe('parseImport', () => {
  it('BOM付きでも読める', () => {
    const d = parseImport('﻿' + JSON.stringify({ version: 1, issuer: { name: '株式会社テスト' }, invoices: [{ items: [{ name: '品', qty: 1, unitPrice: 10, taxRate: 10 }] }] }))
    expect(d.issuer.name).toBe('株式会社テスト')
    expect(d.invoices).toHaveLength(1)
  })
  it('不正な形式は例外', () => {
    expect(() => parseImport('not json')).toThrow()
    expect(() => parseImport('{"version":2}')).toThrow()
    expect(() => parseImport('null')).toThrow()
  })
  it('不正な値を無害化する', () => {
    const d = parseImport(JSON.stringify({ version: 1, invoices: [{ items: [{ name: 5, qty: 'x', unitPrice: 1e99, taxRate: 99 }] }, 7] }))
    expect(d.invoices).toHaveLength(1)
    expect(d.invoices[0].items[0]).toEqual({ name: '', qty: 0, unit: '', unitPrice: 0, taxRate: 10 })
  })
})
