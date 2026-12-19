import { EMPTY_ISSUER, parseAppData, type AppData } from './model'

const KEY = 'invoice-maker-jp:data:v1'

export function loadData(): AppData {
  try {
    const t = localStorage.getItem(KEY)
    if (t) return parseAppData(t)
  } catch {
    // 破損・利用不可時は空データで開始
  }
  return { version: 1, issuer: { ...EMPTY_ISSUER }, invoices: [] }
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function dataToJsonBlob(data: AppData): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function jsonDownloadFileName(date: Date = new Date()): string {
  return `invoice-maker-backup-${ymd(date)}.json`
}

export function ymd(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`
}
