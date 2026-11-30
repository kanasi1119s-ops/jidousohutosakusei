import { describe, expect, it } from 'vitest'
import { emptyData, parseBackup, serializeBackup } from './storage'
import { emptyInvoice } from './invoice'

describe('バックアップ', () => {
  it('往復できる（BOM付きでも可）', () => {
    const d = emptyData()
    d.issuer.name = '山田太郎'
    d.invoices.push(emptyInvoice([]))
    const text = serializeBackup(d)
    const r = parseBackup('﻿' + text)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.issuer.name).toBe('山田太郎')
      expect(r.data.invoices).toHaveLength(1)
    }
  })
  it('不正な形式を拒否する', () => {
    expect(parseBackup('not json').ok).toBe(false)
    expect(parseBackup('{"version":2}').ok).toBe(false)
    const d = emptyData()
    d.invoices.push(emptyInvoice([]))
    const bad = JSON.parse(serializeBackup(d))
    bad.invoices[0].items[0].taxRate = 5
    expect(parseBackup(JSON.stringify(bad)).ok).toBe(false)
    bad.invoices[0].items[0].taxRate = 10
    bad.invoices[0].items[0].unitPrice = 'x'
    expect(parseBackup(JSON.stringify(bad)).ok).toBe(false)
  })
})
