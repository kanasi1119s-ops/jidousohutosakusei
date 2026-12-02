import { isQtyInRange, isUnitPriceInRange, MAX_ITEMS, type LineItem, type PriceMode, type Rounding, type TaxRate } from './tax'

export interface Issuer {
  name: string
  postalCode: string
  address: string
  tel: string
  registrationNumber: string
  bank: string
}

export interface Invoice {
  id: string
  number: string
  issueDate: string
  dueDate: string
  customerName: string
  subject: string
  notes: string
  priceMode: PriceMode
  rounding: Rounding
  items: LineItem[]
}

export interface Workspace {
  issuer: Issuer
  invoices: Invoice[]
}

export const FORMAT_ID = 'invoice-maker/v1'

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export function todayIso(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function emptyIssuer(): Issuer {
  return { name: '', postalCode: '', address: '', tel: '', registrationNumber: '', bank: '' }
}

export function emptyItem(): LineItem {
  return { id: newId(), description: '', qty: 1, unitPrice: 0, rate: 10 }
}

export function emptyInvoice(): Invoice {
  return {
    id: newId(),
    number: '',
    issueDate: todayIso(),
    dueDate: '',
    customerName: '',
    subject: '',
    notes: '',
    priceMode: 'exclusive',
    rounding: 'floor',
    items: [emptyItem()],
  }
}

function str(v: unknown, field: string): string {
  if (typeof v !== 'string') throw new Error(`インポートしたファイルの形式が不正です（${field} が文字列ではありません）。`)
  return v
}
function num(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`インポートしたファイルの形式が不正です（${field} が数値ではありません）。`)
  return v
}

export function validateIssuer(v: any): Issuer {
  if (!v || typeof v !== 'object') throw new Error('インポートしたファイルの形式が不正です（issuer がありません）。')
  return {
    name: str(v.name, 'issuer.name'),
    postalCode: str(v.postalCode, 'issuer.postalCode'),
    address: str(v.address, 'issuer.address'),
    tel: str(v.tel, 'issuer.tel'),
    registrationNumber: str(v.registrationNumber, 'issuer.registrationNumber'),
    bank: str(v.bank, 'issuer.bank'),
  }
}

export function validateInvoice(v: any): Invoice {
  if (!v || typeof v !== 'object') throw new Error('インポートしたファイルの形式が不正です（請求書データが不正）。')
  if (v.priceMode !== 'exclusive' && v.priceMode !== 'inclusive') throw new Error('インポートしたファイルの形式が不正です（priceMode）。')
  if (v.rounding !== 'floor' && v.rounding !== 'round' && v.rounding !== 'ceil') throw new Error('インポートしたファイルの形式が不正です（rounding）。')
  if (!Array.isArray(v.items)) throw new Error('インポートしたファイルの形式が不正です（items）。')
  if (v.items.length > MAX_ITEMS) throw new Error(`インポートしたファイルの形式が不正です（明細が${MAX_ITEMS}件を超えています）。`)
  const items: LineItem[] = v.items.map((it: any, i: number) => {
    const rate = it?.rate
    if (rate !== 10 && rate !== 8 && rate !== 0) throw new Error(`インポートしたファイルの形式が不正です（items[${i}].rate）。`)
    if (!isQtyInRange(num(it.qty, `items[${i}].qty`)) || !isUnitPriceInRange(num(it.unitPrice, `items[${i}].unitPrice`))) throw new Error(`インポートしたファイルの形式が不正です（items[${i}] の数量または単価が範囲外です）。`)
    return {
      id: typeof it.id === 'string' ? it.id : newId(),
      description: str(it.description, `items[${i}].description`),
      qty: num(it.qty, `items[${i}].qty`),
      unitPrice: num(it.unitPrice, `items[${i}].unitPrice`),
      rate: rate as TaxRate,
    }
  })
  return {
    id: typeof v.id === 'string' ? v.id : newId(),
    number: str(v.number, 'number'),
    issueDate: str(v.issueDate, 'issueDate'),
    dueDate: str(v.dueDate, 'dueDate'),
    customerName: str(v.customerName, 'customerName'),
    subject: str(v.subject, 'subject'),
    notes: str(v.notes, 'notes'),
    priceMode: v.priceMode,
    rounding: v.rounding,
    items,
  }
}

export function workspaceToJson(ws: Workspace): string {
  return JSON.stringify({ format: FORMAT_ID, ...ws }, null, 2)
}

export function parseWorkspaceJson(text: string): Workspace {
  const clean = text.replace(/^﻿/, '')
  let parsed: any
  try {
    parsed = JSON.parse(clean)
  } catch {
    throw new Error('インポートしたファイルがJSONとして読み取れません。')
  }
  if (!parsed || parsed.format !== FORMAT_ID) throw new Error('インポートしたファイルの形式が不正です（請求書メーカーのバックアップではありません）。')
  if (!Array.isArray(parsed.invoices)) throw new Error('インポートしたファイルの形式が不正です（invoices）。')
  return { issuer: validateIssuer(parsed.issuer), invoices: parsed.invoices.map(validateInvoice) }
}
