import { emptyInvoice, type Invoice, type Item, type PriceMode, type Rounding, type TaxRate } from './calc'

const KEY = 'invoice-maker:draft:v1'
const FORMAT = 'invoice-maker/v1'

export function saveInvoice(inv: Invoice): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(inv))
  } catch {
    /* 保存不可の環境ではメモリ上のみで動作 */
  }
}

export function loadInvoice(today: string): Invoice {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return sanitizeInvoice(JSON.parse(raw), today)
  } catch {
    /* 破損データは無視して初期値 */
  }
  return emptyInvoice(today)
}

const str = (v: unknown, max = 2000): string => (typeof v === 'string' ? v.slice(0, max) : '')

/** 外部から読み込んだ値を検証・正規化（インポートファイルを信用しない） */
export function sanitizeInvoice(raw: unknown, today: string): Invoice {
  const base = emptyInvoice(today)
  if (typeof raw !== 'object' || raw === null) throw new Error('JSONの形式が正しくありません。')
  const o = raw as Record<string, unknown>
  const items: Item[] = Array.isArray(o.items)
    ? o.items.slice(0, 200).map((x) => {
        const it = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
        const rate = [10, 8, 0].includes(it.rate as number) ? (it.rate as TaxRate) : 10
        const q = Number(it.quantity)
        const p = Number(it.unitPrice)
        return { name: str(it.name, 200), quantity: Number.isFinite(q) ? q : 1, unitPrice: Number.isFinite(p) ? Math.trunc(p) : 0, rate }
      })
    : base.items
  return {
    issuerName: str(o.issuerName, 200),
    issuerAddress: str(o.issuerAddress, 400),
    registrationNumber: str(o.registrationNumber, 40),
    clientName: str(o.clientName, 200),
    invoiceNumber: str(o.invoiceNumber, 60),
    issueDate: /^\d{4}-\d{2}-\d{2}$/.test(str(o.issueDate)) ? str(o.issueDate) : today,
    transactionDate: str(o.transactionDate, 60),
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(str(o.dueDate)) ? str(o.dueDate) : '',
    bankInfo: str(o.bankInfo),
    notes: str(o.notes),
    priceMode: (o.priceMode === 'inclusive' ? 'inclusive' : 'exclusive') as PriceMode,
    rounding: (['floor', 'round', 'ceil'].includes(o.rounding as string) ? o.rounding : 'floor') as Rounding,
    items: items.length ? items : base.items,
  }
}

export function invoiceToJsonBlob(inv: Invoice): Blob {
  return new Blob([JSON.stringify({ format: FORMAT, ...inv }, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function parseInvoiceJsonText(text: string, today: string): Invoice {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  let parsed: unknown
  try {
    parsed = JSON.parse(clean)
  } catch {
    throw new Error('JSONとして読み込めませんでした。')
  }
  return sanitizeInvoice(parsed, today)
}
