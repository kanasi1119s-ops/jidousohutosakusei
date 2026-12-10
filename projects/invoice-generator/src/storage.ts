import { validateInvoice, type Invoice } from './model'

const KEY = 'invoice-generator:draft:v1'

export function saveDraft(inv: Invoice): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(inv))
  } catch {
    // ストレージ使用不可でも致命的にしない
  }
}

export function loadDraft(): Invoice | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? validateInvoice(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function invoiceToJsonBlob(inv: Invoice): Blob {
  return new Blob([JSON.stringify(inv, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function parseInvoiceJson(text: string): Invoice {
  return validateInvoice(JSON.parse(text.replace(/^﻿/, '')))
}
