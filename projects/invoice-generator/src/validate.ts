import type { AppData, Invoice, Issuer, LineItem, RoundingMode, TaxRate } from './types'

/** 全角英数・記号を半角にし、前後の空白を除く */
export function normalizeText(s: string): string {
  return s.normalize('NFKC').trim()
}

/** 数値入力の解析。全角数字・カンマ付きも許容。解析できなければ null */
export function parseNumber(s: string): number | null {
  const t = normalizeText(s).replace(/[,\s]/g, '')
  if (t === '') return null
  if (!/^-?\d+(\.\d*)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** 適格請求書発行事業者の登録番号（T + 13桁）の形式チェック。空は未登録として許容 */
export function isValidRegistrationNumber(s: string): boolean {
  const t = normalizeText(s).toUpperCase()
  return t === '' || /^T\d{13}$/.test(t)
}

const MAX_TEXT = 2000
const MAX_ITEMS = 200

function str(v: unknown, max = MAX_TEXT): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12 ? v : 0
}

export function sanitizeItem(v: unknown): LineItem {
  const o = (v ?? {}) as Record<string, unknown>
  const rate = o.taxRate === 8 ? 8 : o.taxRate === 0 ? 0 : 10
  return {
    name: str(o.name, 200),
    qty: num(o.qty),
    unit: str(o.unit, 20),
    unitPrice: num(o.unitPrice),
    taxRate: rate as TaxRate,
  }
}

export function emptyIssuer(): Issuer {
  return { name: '', registrationNumber: '', address: '', tel: '', bank: '' }
}

export function sanitizeIssuer(v: unknown): Issuer {
  const o = (v ?? {}) as Record<string, unknown>
  return {
    name: str(o.name, 200),
    registrationNumber: str(o.registrationNumber, 20),
    address: str(o.address),
    tel: str(o.tel, 40),
    bank: str(o.bank),
  }
}

export function sanitizeInvoice(v: unknown): Invoice | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  if (!Array.isArray(o.items)) return null
  const rounding: RoundingMode = o.rounding === 'round' || o.rounding === 'ceil' ? o.rounding : 'floor'
  return {
    id: str(o.id, 64) || `inv-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    title: str(o.title, 100) || '請求書',
    number: str(o.number, 64),
    issueDate: str(o.issueDate, 10),
    dueDate: str(o.dueDate, 10),
    clientName: str(o.clientName, 200),
    items: o.items.slice(0, MAX_ITEMS).map(sanitizeItem),
    notes: str(o.notes),
    rounding,
    withholding: o.withholding === true,
    updatedAt: str(o.updatedAt, 40),
  }
}

/** JSONインポートの検証。不正なら Error を投げる */
export function parseImport(text: string): AppData {
  const stripped = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  let raw: unknown
  try {
    raw = JSON.parse(stripped)
  } catch {
    throw new Error('JSONとして読み込めませんでした')
  }
  const o = raw as Record<string, unknown>
  if (typeof o !== 'object' || o === null || o.version !== 1 || !Array.isArray(o.invoices)) {
    throw new Error('このサイトのバックアップファイルではありません')
  }
  const invoices = o.invoices.map(sanitizeInvoice).filter((x): x is Invoice => x !== null)
  return { version: 1, issuer: sanitizeIssuer(o.issuer), invoices }
}
