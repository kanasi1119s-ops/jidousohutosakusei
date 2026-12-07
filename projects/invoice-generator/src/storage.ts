import { emptyIssuer, parseAppData, type AppData } from './model'

const STORAGE_KEY = 'invoice-generator:data:v1'

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return parseAppData(raw)
  } catch {
    // 破損・ストレージ使用不可でも致命的にしない
  }
  return { version: 1, issuer: emptyIssuer(), invoices: [] }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // プライベートモード等で保存できない場合は無視（JSONエクスポートで退避可能）
  }
}

export function dataToJsonBlob(data: AppData): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
}
