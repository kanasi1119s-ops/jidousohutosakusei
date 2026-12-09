import { DEFAULT_LIMIT_INPUT, validateLimitInput, type LimitInput } from './calc'
import { validateDonation, type Donation } from './donations'

const KEY = 'furusato-limit-manager:data:v1'

export interface AppData {
  version: 1
  input: LimitInput
  donations: Donation[]
}

export function defaultData(): AppData {
  return { version: 1, input: { ...DEFAULT_LIMIT_INPUT }, donations: [] }
}

/** 任意のJSONから AppData を検証して取り出す。不正なら Error を投げる */
export function parseAppData(text: string): AppData {
  // 先頭のBOMは取り除く
  const parsed = JSON.parse(text.replace(/^﻿/, ''))
  if (typeof parsed !== 'object' || parsed === null) throw new Error('ファイルの形式が不正です。')
  const input = { ...DEFAULT_LIMIT_INPUT, ...(parsed.input ?? {}) } as LimitInput
  const errs = validateLimitInput(input)
  if (errs.length > 0) throw new Error('設定の値が不正です: ' + errs[0])
  if (!['none', 'eligible', 'ineligible'].includes(input.spouse)) throw new Error('設定の値が不正です: 配偶者')
  const list = Array.isArray(parsed.donations) ? parsed.donations : []
  const donations: Donation[] = list.map((d: Donation, idx: number) => {
    const e = validateDonation({
      date: String(d?.date),
      municipality: String(d?.municipality ?? ''),
      amountYen: Number(d?.amountYen),
      method: d?.method,
    })
    if (e.length > 0) throw new Error(`寄附記録 ${idx + 1} 件目が不正です: ${e[0]}`)
    return {
      id: typeof d.id === 'string' && d.id ? d.id : String(idx) + Date.now().toString(36),
      date: d.date,
      municipality: String(d.municipality).trim(),
      amountYen: Number(d.amountYen),
      method: d.method,
    }
  })
  return { version: 1, input, donations }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    // ストレージ使用不可（プライベートモード等）でも致命的にしない
  }
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultData()
    return parseAppData(raw)
  } catch {
    return defaultData()
  }
}

export function dataToJsonBlob(data: AppData): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function jsonDownloadFileName(date: Date = new Date()): string {
  return `furusato-data-${ymd(date)}.json`
}

export function ymd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
