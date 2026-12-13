export type TaxRate = 10 | 8 | 0
export type Rounding = 'floor' | 'round' | 'ceil'
export type PriceMode = 'exclusive' | 'inclusive'

export interface LineItem {
  description: string
  quantity: number
  unitPrice: number
  taxRate: TaxRate
}

export interface Issuer {
  name: string
  address: string
  registrationNo: string
  contact: string
  bank: string
}

export interface Invoice {
  id: string
  number: string
  issueDate: string
  dueDate: string
  issuer: Issuer
  clientName: string
  subject: string
  items: LineItem[]
  priceMode: PriceMode
  rounding: Rounding
  withholding: boolean
  notes: string
}
