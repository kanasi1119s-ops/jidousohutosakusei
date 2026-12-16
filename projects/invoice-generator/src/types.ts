export type TaxRate = 10 | 8 | 0
export type RoundingMode = 'floor' | 'round' | 'ceil'

export interface LineItem {
  name: string
  qty: number
  unit: string
  unitPrice: number
  /** 10=標準税率, 8=軽減税率, 0=非課税・不課税 */
  taxRate: TaxRate
}

export interface Issuer {
  name: string
  registrationNumber: string
  address: string
  tel: string
  bank: string
}

export interface Invoice {
  id: string
  title: string
  number: string
  issueDate: string
  dueDate: string
  clientName: string
  items: LineItem[]
  notes: string
  rounding: RoundingMode
  withholding: boolean
  updatedAt: string
}

export interface AppData {
  version: 1
  issuer: Issuer
  invoices: Invoice[]
}

export interface RateTotal {
  rate: TaxRate
  subtotal: number
  tax: number
}

export interface InvoiceTotals {
  lineAmounts: number[]
  byRate: RateTotal[]
  subtotal: number
  tax: number
  total: number
  withholdingTax: number
  payable: number
}
