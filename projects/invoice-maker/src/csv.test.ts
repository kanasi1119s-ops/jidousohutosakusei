import { describe, expect, it } from 'vitest'
import { buildInvoiceCsv, csvFileName, escapeCsvField, safeFileStem } from './csv'
import { emptyInvoice, parseWorkspaceJson, workspaceToJson, emptyIssuer } from './model'

describe('CSV', () => {
  it('先頭にBOMを付け、日本語ヘッダーを含む', () => {
    const inv = emptyInvoice()
    inv.number = 'INV-1'
    inv.items[0] = { id: 'a', description: 'デザイン費, 初期', qty: 2, unitPrice: 1000, rate: 10 }
    const csv = buildInvoiceCsv(inv)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('請求書番号')
    expect(csv).toContain('"デザイン費, 初期"')
    expect(csv).toContain('税込合計,2200')
  })
  it('数式インジェクションを無効化する', () => {
    expect(escapeCsvField('=1+1')).toBe("'=1+1")
    expect(escapeCsvField('@x')).toBe("'@x")
    expect(escapeCsvField('-300')).toBe('-300')
    expect(escapeCsvField('-abc')).toBe("'-abc")
  })
  it('ファイル名は英数字のみ', () => {
    expect(safeFileStem('請求書 No.1/あ')).toBe('No-1')
    expect(safeFileStem('日本語のみ')).toBe('invoice')
    const inv = emptyInvoice()
    inv.number = '請求書'
    inv.issueDate = '2026-12-02'
    expect(csvFileName(inv)).toBe('invoice-2026-12-02.csv')
  })
})

describe('JSON往復', () => {
  it('エクスポート→インポートで一致（BOM付きも許容）', () => {
    const inv = emptyInvoice()
    inv.customerName = '株式会社テスト'
    const ws = { issuer: { ...emptyIssuer(), name: '山田太郎' }, invoices: [inv] }
    const back = parseWorkspaceJson('﻿' + workspaceToJson(ws))
    expect(back.issuer.name).toBe('山田太郎')
    expect(back.invoices[0].customerName).toBe('株式会社テスト')
  })
  it('不正なファイルは日本語のエラーで拒否する', () => {
    expect(() => parseWorkspaceJson('not json')).toThrow('JSON')
    expect(() => parseWorkspaceJson('{"format":"other"}')).toThrow('形式が不正')
    const bad = JSON.stringify({ format: 'invoice-maker/v1', issuer: emptyIssuer(), invoices: [{ priceMode: 'x' }] })
    expect(() => parseWorkspaceJson(bad)).toThrow('priceMode')
  })
})
