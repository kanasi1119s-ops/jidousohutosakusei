import { emptyIssuer, type Invoice, type Issuer, type LineItem, type Rounding, type TaxRate } from './invoice'

export interface AppData {
  version: 1
  issuer: Issuer
  invoices: Invoice[]
}

const KEY = 'invoice-maker:v1'
const MAX_BACKUP_BYTES = 5 * 1024 * 1024
const MAX_INVOICES = 2000
const MAX_ITEMS = 500

export function emptyData(): AppData {
  return { version: 1, issuer: emptyIssuer(), invoices: [] }
}

const str = (v: unknown, max = 2000): string | null => (typeof v === 'string' && v.length <= max ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12 ? v : null)

function parseItem(v: unknown): LineItem | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const id = str(o.id, 100)
  const name = str(o.name, 500)
  const quantity = num(o.quantity)
  const unitPrice = num(o.unitPrice)
  if (id === null || name === null || quantity === null || unitPrice === null) return null
  if (o.taxRate !== 10 && o.taxRate !== 8 && o.taxRate !== 0) return null
  return { id, name, quantity, unitPrice, taxRate: o.taxRate as TaxRate }
}

function parseInvoice(v: unknown): Invoice | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const id = str(o.id, 100)
  const number = str(o.number, 200)
  const issueDate = str(o.issueDate, 10)
  const dueDate = str(o.dueDate, 10)
  const customer = str(o.customer, 500)
  const notes = str(o.notes, 5000)
  const updatedAt = str(o.updatedAt, 40)
  if ([id, number, issueDate, dueDate, customer, notes, updatedAt].some((x) => x === null)) return null
  if (o.rounding !== 'floor' && o.rounding !== 'round' && o.rounding !== 'ceil') return null
  if (!Array.isArray(o.items) || o.items.length > MAX_ITEMS) return null
  const items = o.items.map(parseItem)
  if (items.some((i) => i === null)) return null
  return {
    id: id!, number: number!, issueDate: issueDate!, dueDate: dueDate!, customer: customer!, notes: notes!,
    rounding: o.rounding as Rounding, items: items as LineItem[], updatedAt: updatedAt!,
  }
}

export function parseIssuer(v: unknown): Issuer | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const name = str(o.name, 500)
  const address = str(o.address, 1000)
  const phone = str(o.phone, 100)
  const registrationNumber = str(o.registrationNumber, 50)
  const bank = str(o.bank, 1000)
  if ([name, address, phone, registrationNumber, bank].some((x) => x === null)) return null
  return { name: name!, address: address!, phone: phone!, registrationNumber: registrationNumber!, bank: bank! }
}

export type ParseResult = { ok: true; data: AppData } | { ok: false; error: string }

/** バックアップJSON（先頭のBOMは除去）を厳密に検証して読み込む。 */
export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: 'ファイルが大きすぎます（5MBまで）' }
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    return { ok: false, error: 'JSONとして読み込めませんでした' }
  }
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'バックアップ形式ではありません' }
  const o = raw as Record<string, unknown>
  if (o.version !== 1) return { ok: false, error: '対応していないバージョンです' }
  const issuer = parseIssuer(o.issuer)
  if (issuer === null) return { ok: false, error: '発行者情報の形式が正しくありません' }
  if (!Array.isArray(o.invoices) || o.invoices.length > MAX_INVOICES) return { ok: false, error: '請求書データの形式が正しくありません' }
  const invoices = o.invoices.map(parseInvoice)
  if (invoices.some((i) => i === null)) return { ok: false, error: '請求書データに不正な項目があります' }
  return { ok: true, data: { version: 1, issuer, invoices: invoices as Invoice[] } }
}

export function serializeBackup(data: AppData): string {
  return JSON.stringify(data, null, 2) + '\n'
}

export function loadData(): AppData {
  try {
    const text = localStorage.getItem(KEY)
    if (text) {
      const r = parseBackup(text)
      if (r.ok) return r.data
    }
  } catch {
    // localStorage が使えない環境では空データで開始する
  }
  return emptyData()
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(KEY, serializeBackup(data))
    return true
  } catch {
    return false
  }
}

export function backupBlob(data: AppData): Blob {
  return new Blob([serializeBackup(data)], { type: 'application/json;charset=utf-8' })
}
