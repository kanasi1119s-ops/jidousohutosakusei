import type { LineItem, PriceMode, Rounding, TaxRate } from './calc'

export interface Issuer {
  name: string
  address: string
  phone: string
  email: string
  registrationNumber: string
  bank: string
}

export interface Invoice {
  id: string
  number: string
  issueDate: string
  dueDate: string
  clientName: string
  subject: string
  notes: string
  items: LineItem[]
  priceMode: PriceMode
  rounding: Rounding
  withholding: boolean
  updatedAt: string
}

export interface AppData {
  version: 1
  issuer: Issuer
  invoices: Invoice[]
  currentId: string | null
}

const STORAGE_KEY = 'invoice-maker:data:v1'

export function emptyIssuer(): Issuer {
  return { name: '', address: '', phone: '', email: '', registrationNumber: '', bank: '' }
}

export function emptyData(): AppData {
  return { version: 1, issuer: emptyIssuer(), invoices: [], currentId: null }
}

export function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  } catch {
    // 非セキュアコンテキスト等では下のフォールバックを使う
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

const str = (v: unknown, max = 2000): string => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

function sanitizeItem(v: unknown): LineItem {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const rate = o.taxRate === 8 || o.taxRate === 0 ? (o.taxRate as TaxRate) : 10
  return {
    id: str(o.id, 100) || newId(),
    name: str(o.name, 300),
    quantity: num(o.quantity),
    unitPrice: num(o.unitPrice),
    taxRate: rate,
  }
}

function sanitizeInvoice(v: unknown): Invoice {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const rounding: Rounding = o.rounding === 'round' || o.rounding === 'ceil' ? o.rounding : 'floor'
  const priceMode: PriceMode = o.priceMode === 'inclusive' ? 'inclusive' : 'exclusive'
  const items = Array.isArray(o.items) ? o.items.slice(0, 500).map(sanitizeItem) : []
  return {
    id: str(o.id, 100) || newId(),
    number: str(o.number, 100),
    issueDate: /^\d{4}-\d{2}-\d{2}$/.test(str(o.issueDate)) ? str(o.issueDate) : '',
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(str(o.dueDate)) ? str(o.dueDate) : '',
    clientName: str(o.clientName, 300),
    subject: str(o.subject, 300),
    notes: str(o.notes, 3000),
    items,
    priceMode,
    rounding,
    withholding: o.withholding === true,
    updatedAt: str(o.updatedAt, 40),
  }
}

/** 任意のJSON値を検証して AppData にする。形式が違う場合は例外 */
export function sanitizeData(v: unknown): AppData {
  if (!v || typeof v !== 'object') throw new Error('ファイルの形式が不正です。')
  const o = v as Record<string, unknown>
  if (o.version !== 1) throw new Error('対応していないバックアップ形式です（version が 1 ではありません）。')
  if (!Array.isArray(o.invoices)) throw new Error('ファイルの形式が不正です（invoices がありません）。')
  const is = (o.issuer && typeof o.issuer === 'object' ? o.issuer : {}) as Record<string, unknown>
  const invoices = o.invoices.slice(0, 5000).map(sanitizeInvoice)
  const currentId = typeof o.currentId === 'string' && invoices.some((i) => i.id === o.currentId) ? o.currentId : null
  return {
    version: 1,
    issuer: {
      name: str(is.name, 300),
      address: str(is.address, 500),
      phone: str(is.phone, 100),
      email: str(is.email, 200),
      registrationNumber: str(is.registrationNumber, 50),
      bank: str(is.bank, 500),
    },
    invoices,
    currentId,
  }
}

export function parseBackupText(text: string): AppData {
  const body = text.replace(/^\uFEFF/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    throw new Error('JSONとして読み込めませんでした。バックアップファイルを選択してください。')
  }
  return sanitizeData(parsed)
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyData()
    return sanitizeData(JSON.parse(raw))
  } catch {
    return emptyData()
  }
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function dataToJsonBlob(data: AppData): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function backupFileName(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `invoice-maker-backup-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`
}
