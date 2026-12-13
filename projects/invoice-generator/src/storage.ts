import type { Invoice, Issuer, LineItem, Rounding, PriceMode, TaxRate } from './types'

const KEY = 'invoice-generator:data:v1'

export interface AppData {
  issuer: Issuer
  invoices: Invoice[]
  draft: Invoice | null
}

export const emptyIssuer = (): Issuer => ({ name: '', address: '', registrationNo: '', contact: '', bank: '' })

export function newInvoice(issuer: Issuer, today: string, number = ''): Invoice {
  return {
    id: 'inv-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    number,
    issueDate: today,
    dueDate: '',
    issuer: { ...issuer },
    clientName: '',
    subject: '',
    items: [{ description: '', quantity: 1, unitPrice: 0, taxRate: 10 }],
    priceMode: 'exclusive',
    rounding: 'floor',
    withholding: false,
    notes: '',
  }
}

const str = (v: unknown, max = 2000): string => (typeof v === 'string' ? v.slice(0, max) : '')

export function sanitizeIssuer(v: any): Issuer {
  return {
    name: str(v?.name, 200),
    address: str(v?.address, 500),
    registrationNo: str(v?.registrationNo, 30),
    contact: str(v?.contact, 200),
    bank: str(v?.bank, 500),
  }
}

/** 外部（localStorage / インポートファイル）由来のデータを検証して Invoice に整える。不正なら例外 */
export function sanitizeInvoice(v: any): Invoice {
  if (!v || typeof v !== 'object' || !Array.isArray(v.items)) {
    throw new Error('請求書データの形式が不正です。')
  }
  const items: LineItem[] = v.items.slice(0, 200).map((it: any) => {
    if (typeof it?.quantity !== 'number' || typeof it?.unitPrice !== 'number') {
      throw new Error('明細の数量・単価が数値ではありません。')
    }
    const rate: TaxRate = it.taxRate === 8 ? 8 : it.taxRate === 0 ? 0 : 10
    return { description: str(it.description, 300), quantity: it.quantity, unitPrice: it.unitPrice, taxRate: rate }
  })
  const rounding: Rounding = v.rounding === 'round' || v.rounding === 'ceil' ? v.rounding : 'floor'
  const priceMode: PriceMode = v.priceMode === 'inclusive' ? 'inclusive' : 'exclusive'
  return {
    id: str(v.id, 60) || 'inv-' + Date.now().toString(36),
    number: str(v.number, 60),
    issueDate: str(v.issueDate, 10),
    dueDate: str(v.dueDate, 10),
    issuer: sanitizeIssuer(v.issuer),
    clientName: str(v.clientName, 200),
    subject: str(v.subject, 200),
    items,
    priceMode,
    rounding,
    withholding: v.withholding === true,
    notes: str(v.notes, 2000),
  }
}

export function loadData(): AppData {
  const fallback: AppData = { issuer: emptyIssuer(), invoices: [], draft: null }
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const p = JSON.parse(raw)
    const invoices: Invoice[] = []
    for (const x of Array.isArray(p.invoices) ? p.invoices : []) {
      try {
        invoices.push(sanitizeInvoice(x))
      } catch {
        /* 壊れた1件は無視 */
      }
    }
    let draft: Invoice | null = null
    try {
      draft = p.draft ? sanitizeInvoice(p.draft) : null
    } catch {
      draft = null
    }
    return { issuer: sanitizeIssuer(p.issuer), invoices, draft }
  } catch {
    return fallback
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    /* 保存不可環境でも致命的にしない */
  }
}

export interface ExportFile {
  app: 'invoice-generator'
  version: 1
  issuer: Issuer
  invoices: Invoice[]
}

export function buildExportBlob(data: AppData): Blob {
  const f: ExportFile = { app: 'invoice-generator', version: 1, issuer: data.issuer, invoices: data.invoices }
  return new Blob([JSON.stringify(f, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function parseImport(text: string): { issuer: Issuer; invoices: Invoice[] } {
  const clean = text.replace(/^﻿/, '')
  let p: any
  try {
    p = JSON.parse(clean)
  } catch {
    throw new Error('インポートしたファイルがJSONとして読み込めません。')
  }
  if (p?.app !== 'invoice-generator' || !Array.isArray(p.invoices)) {
    throw new Error('このアプリで書き出したバックアップファイルではありません。')
  }
  return { issuer: sanitizeIssuer(p.issuer), invoices: p.invoices.map(sanitizeInvoice) }
}
