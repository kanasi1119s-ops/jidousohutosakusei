export type DocType = 'invoice' | 'quote' | 'delivery'
export type TaxRate = '10' | '8' | '0'
export type PriceMode = 'exclusive' | 'inclusive'
export type RoundingMode = 'floor' | 'round' | 'ceil'
export type Honorific = '御中' | '様' | ''

export interface Issuer {
  name: string
  postal: string
  address: string
  tel: string
  email: string
  /** 適格請求書発行事業者の登録番号（T + 13桁）。未登録なら空 */
  registrationNumber: string
  bankInfo: string
}

export interface LineItem {
  id: string
  name: string
  /** 入力された生の文字列（全角数字・カンマ混じりでも受け付ける） */
  qty: string
  unitPrice: string
  taxRate: TaxRate
}

export interface DocState {
  docType: DocType
  number: string
  issueDate: string
  dueDate: string
  clientName: string
  honorific: Honorific
  subject: string
  items: LineItem[]
  priceMode: PriceMode
  rounding: RoundingMode
  withholding: boolean
  notes: string
}

export interface SavedDoc {
  id: string
  savedAt: string
  doc: DocState
}

export interface AppData {
  version: 1
  issuer: Issuer
  current: DocState
  saved: SavedDoc[]
}
