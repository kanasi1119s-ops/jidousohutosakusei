import type { LineItem, Rounding } from './calc'

export interface Issuer {
  name: string
  address: string
  registrationNumber: string
  bank: string
}

export interface Invoice {
  id: string
  number: string
  issueDate: string
  dueDate: string
  clientName: string
  items: LineItem[]
  rounding: Rounding
  withholding: boolean
  note: string
}

export interface AppData {
  version: 1
  issuer: Issuer
  invoices: Invoice[]
}

export const emptyIssuer = (): Issuer => ({ name: '', address: '', registrationNumber: '', bank: '' })
export const emptyData = (): AppData => ({ version: 1, issuer: emptyIssuer(), invoices: [] })

const str = (v: unknown, max = 2000): string => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

function sanitizeInvoice(v: unknown): Invoice | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const items: LineItem[] = Array.isArray(o.items)
    ? o.items.slice(0, 200).map((x) => {
        const it = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
        return {
          description: str(it.description, 200),
          quantity: Math.max(0, num(it.quantity)),
          unitPriceYen: Math.max(0, num(it.unitPriceYen)),
          taxRate: it.taxRate === 8 ? 8 : 10,
        } as LineItem
      })
    : []
  const rounding: Rounding = o.rounding === 'round' || o.rounding === 'ceil' ? o.rounding : 'floor'
  const id = str(o.id, 64)
  if (id === '') return null
  return {
    id,
    number: str(o.number, 64),
    issueDate: str(o.issueDate, 10),
    dueDate: str(o.dueDate, 10),
    clientName: str(o.clientName, 200),
    items,
    rounding,
    withholding: o.withholding === true,
    note: str(o.note),
  }
}

/** JSON文字列（先頭BOM許容）を検証・サニタイズして AppData にする。不正なら Error を投げる。 */
export function parseBackup(text: string): AppData {
  const raw = text.replace(/^\uFEFF/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('JSONとして読み込めませんでした。')
  }
  if (typeof parsed !== 'object' || parsed === null || (parsed as { version?: unknown }).version !== 1) {
    throw new Error('このツールのバックアップファイルではありません。')
  }
  const p = parsed as Record<string, unknown>
  const iss = (typeof p.issuer === 'object' && p.issuer !== null ? p.issuer : {}) as Record<string, unknown>
  const invoices = Array.isArray(p.invoices)
    ? p.invoices.slice(0, 5000).map(sanitizeInvoice).filter((x): x is Invoice => x !== null)
    : []
  return {
    version: 1,
    issuer: {
      name: str(iss.name, 200),
      address: str(iss.address, 500),
      registrationNumber: str(iss.registrationNumber, 32),
      bank: str(iss.bank, 500),
    },
    invoices,
  }
}

const KEY = 'invoice-generator:v1'

export function loadData(): AppData {
  try {
    const t = localStorage.getItem(KEY)
    return t ? parseBackup(t) : emptyData()
  } catch {
    return emptyData()
  }
}

export function saveData(d: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
    return true
  } catch {
    return false
  }
}
