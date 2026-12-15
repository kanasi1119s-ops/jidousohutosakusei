import type { AppData, DocState, DocType, Honorific, Issuer, LineItem, PriceMode, RoundingMode, SavedDoc, TaxRate } from './types'

const STORAGE_KEY = 'invoice-maker-offline:data:v1'

let idCounter = 0
export function newId(): string {
  idCounter += 1
  return `${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function todayString(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function emptyIssuer(): Issuer {
  return { name: '', postal: '', address: '', tel: '', email: '', registrationNumber: '', bankInfo: '' }
}

export function emptyItem(): LineItem {
  return { id: newId(), name: '', qty: '1', unitPrice: '', taxRate: '10' }
}

export function emptyDoc(date: Date = new Date()): DocState {
  const today = todayString(date)
  return {
    docType: 'invoice',
    number: `INV-${today.replace(/-/g, '')}-01`,
    issueDate: today,
    dueDate: '',
    clientName: '',
    honorific: '御中',
    subject: '',
    items: [emptyItem()],
    priceMode: 'exclusive',
    rounding: 'floor',
    withholding: false,
    notes: '',
  }
}

export function emptyAppData(): AppData {
  return { version: 1, issuer: emptyIssuer(), current: emptyDoc(), saved: [] }
}

const DOC_TYPES: DocType[] = ['invoice', 'quote', 'delivery']
const RATES: TaxRate[] = ['10', '8', '0']
const PRICE_MODES: PriceMode[] = ['exclusive', 'inclusive']
const ROUNDINGS: RoundingMode[] = ['floor', 'round', 'ceil']
const HONORIFICS: Honorific[] = ['御中', '様', '']

function str(v: unknown, max = 5000): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}
function pick<T extends string>(v: unknown, allowed: T[], fallback: T): T {
  return typeof v === 'string' && (allowed as string[]).includes(v) ? (v as T) : fallback
}

/** 外部から読み込んだデータ（localStorage・インポートファイル）を検証し、安全な形に整える */
export function sanitizeIssuer(raw: unknown): Issuer {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    name: str(o.name, 200),
    postal: str(o.postal, 20),
    address: str(o.address, 500),
    tel: str(o.tel, 50),
    email: str(o.email, 200),
    registrationNumber: str(o.registrationNumber, 30),
    bankInfo: str(o.bankInfo, 1000),
  }
}

export function sanitizeDoc(raw: unknown): DocState {
  const base = emptyDoc()
  if (!raw || typeof raw !== 'object') return base
  const o = raw as Record<string, unknown>
  const itemsRaw = Array.isArray(o.items) ? o.items.slice(0, 200) : []
  const items: LineItem[] = itemsRaw.map((it) => {
    const r = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>
    return {
      id: newId(),
      name: str(r.name, 300),
      qty: str(r.qty, 30),
      unitPrice: str(r.unitPrice, 30),
      taxRate: pick(r.taxRate, RATES, '10'),
    }
  })
  return {
    docType: pick(o.docType, DOC_TYPES, 'invoice'),
    number: str(o.number, 60),
    issueDate: str(o.issueDate, 10),
    dueDate: str(o.dueDate, 10),
    clientName: str(o.clientName, 200),
    honorific: pick(o.honorific, HONORIFICS, '御中'),
    subject: str(o.subject, 300),
    items: items.length > 0 ? items : [emptyItem()],
    priceMode: pick(o.priceMode, PRICE_MODES, 'exclusive'),
    rounding: pick(o.rounding, ROUNDINGS, 'floor'),
    withholding: o.withholding === true,
    notes: str(o.notes, 2000),
  }
}

export function sanitizeAppData(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') throw new Error('ファイルの形式が不正です。')
  const o = raw as Record<string, unknown>
  if (o.version !== 1) throw new Error('対応していないバージョンのファイルです。')
  const savedRaw = Array.isArray(o.saved) ? o.saved.slice(0, 500) : []
  const saved: SavedDoc[] = savedRaw.map((s) => {
    const r = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
    return { id: newId(), savedAt: str(r.savedAt, 40), doc: sanitizeDoc(r.doc) }
  })
  return { version: 1, issuer: sanitizeIssuer(o.issuer), current: sanitizeDoc(o.current), saved }
}

export function saveAppData(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyAppData()
    return sanitizeAppData(JSON.parse(raw))
  } catch {
    return emptyAppData()
  }
}

export function clearAppData(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 無視
  }
}

export function appDataToJsonBlob(data: AppData): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function parseAppDataText(text: string): AppData {
  const clean = text.replace(/^\uFEFF/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(clean)
  } catch {
    throw new Error('JSONとして読み込めませんでした。')
  }
  return sanitizeAppData(parsed)
}
