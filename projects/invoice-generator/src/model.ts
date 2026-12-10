import type { Item, Rounding } from './calc'

export interface Invoice {
  issuerName: string
  regNo: string
  issuerAddress: string
  clientName: string
  invoiceNo: string
  issueDate: string
  dueDate: string
  items: Item[]
  rounding: Rounding
  bank: string
  notes: string
}

export function emptyInvoice(today: string): Invoice {
  return {
    issuerName: '',
    regNo: '',
    issuerAddress: '',
    clientName: '',
    invoiceNo: '',
    issueDate: today,
    dueDate: '',
    items: [{ name: '', qty: 1, unitPrice: 0, rate: 10 }],
    rounding: 'floor',
    bank: '',
    notes: '',
  }
}

const STR_KEYS = [
  'issuerName', 'regNo', 'issuerAddress', 'clientName', 'invoiceNo',
  'issueDate', 'dueDate', 'bank', 'notes',
] as const

/** 未知のデータを検証して Invoice に変換する。不正なら Error を投げる。 */
export function validateInvoice(raw: unknown): Invoice {
  if (typeof raw !== 'object' || raw === null) throw new Error('ファイルの形式が不正です。')
  const o = raw as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of STR_KEYS) {
    if (typeof o[k] !== 'string') throw new Error(`ファイルの形式が不正です（${k}）。`)
    out[k] = (o[k] as string).slice(0, 2000)
  }
  if (o.rounding !== 'floor' && o.rounding !== 'round' && o.rounding !== 'ceil') {
    throw new Error('ファイルの形式が不正です（rounding）。')
  }
  if (!Array.isArray(o.items) || o.items.length > 200) throw new Error('ファイルの形式が不正です（items）。')
  const items: Item[] = o.items.map((it) => {
    const i = it as Record<string, unknown>
    if (
      typeof i?.name !== 'string' ||
      typeof i.qty !== 'number' || !Number.isFinite(i.qty) ||
      typeof i.unitPrice !== 'number' || !Number.isFinite(i.unitPrice) ||
      (i.rate !== 10 && i.rate !== 8)
    ) {
      throw new Error('ファイルの形式が不正です（明細）。')
    }
    return { name: i.name.slice(0, 500), qty: i.qty, unitPrice: i.unitPrice, rate: i.rate }
  })
  return { ...(out as Omit<Invoice, 'items' | 'rounding'>), items, rounding: o.rounding }
}
