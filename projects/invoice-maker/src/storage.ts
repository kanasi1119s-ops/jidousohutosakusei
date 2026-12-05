import { emptyInvoice, type Invoice, type Issuer, type Item, type TaxRate } from './invoice'

const KEY = 'invoice-maker:v1'

export interface AppData {
  version: 1
  current: Invoice
  saved: Invoice[]
}

const isStr = (v: unknown): v is string => typeof v === 'string'

export function sanitizeInvoice(raw: unknown): Invoice {
  if (!raw || typeof raw !== 'object') throw new Error('請求書データの形式が不正です。')
  const r = raw as Record<string, unknown>
  const base = emptyInvoice('')
  const iss = (r.issuer ?? {}) as Record<string, unknown>
  const issuer: Issuer = {
    name: isStr(iss.name) ? iss.name : '',
    address: isStr(iss.address) ? iss.address : '',
    registrationNumber: isStr(iss.registrationNumber) ? iss.registrationNumber : '',
    contact: isStr(iss.contact) ? iss.contact : '',
    bank: isStr(iss.bank) ? iss.bank : '',
  }
  if (!Array.isArray(r.items)) throw new Error('インポートしたファイルの形式が不正です（items が配列ではありません）。')
  const items: Item[] = r.items.map((x) => {
    const it = (x ?? {}) as Record<string, unknown>
    const rate = it.taxRate === 8 || it.taxRate === 0 ? (it.taxRate as TaxRate) : 10
    return {
      name: isStr(it.name) ? it.name : '',
      qty: typeof it.qty === 'number' ? it.qty : 1,
      unitPriceYen: typeof it.unitPriceYen === 'number' ? it.unitPriceYen : 0,
      taxRate: rate,
    }
  })
  return {
    number: isStr(r.number) ? r.number : '',
    issueDate: isStr(r.issueDate) ? r.issueDate : '',
    dueDate: isStr(r.dueDate) ? r.dueDate : '',
    tradeDate: isStr(r.tradeDate) ? r.tradeDate : '',
    clientName: isStr(r.clientName) ? r.clientName : '',
    issuer,
    items,
    priceMode: r.priceMode === 'inclusive' ? 'inclusive' : 'exclusive',
    rounding: r.rounding === 'round' || r.rounding === 'ceil' ? r.rounding : base.rounding,
    withholding: r.withholding === true,
    note: isStr(r.note) ? r.note : '',
  }
}

export function parseAppData(text: string): AppData {
  const clean = text.replace(/^﻿/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(clean)
  } catch {
    throw new Error('インポートしたファイルがJSONとして読めませんでした。')
  }
  const p = parsed as Record<string, unknown>
  if (!p || typeof p !== 'object' || !p.current) throw new Error('インポートしたファイルの形式が不正です。')
  return {
    version: 1,
    current: sanitizeInvoice(p.current),
    saved: Array.isArray(p.saved) ? p.saved.map(sanitizeInvoice) : [],
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    // ストレージ不可（プライベートモード等）でも致命的にしない
  }
}

export function loadData(): AppData | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? parseAppData(raw) : null
  } catch {
    return null
  }
}

export function dataJsonBlob(data: AppData): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
}
