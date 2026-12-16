import type { AppData } from './types'
import { emptyIssuer, parseImport } from './validate'

const KEY = 'invoice-generator:v1'

export function defaultData(): AppData {
  return { version: 1, issuer: emptyIssuer(), invoices: [] }
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultData()
    return parseImport(raw)
  } catch {
    return defaultData()
  }
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function exportJson(data: AppData): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
}
