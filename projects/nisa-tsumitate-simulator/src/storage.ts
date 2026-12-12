import type { SimInput } from './calc'

const KEY = 'nisa-tsumitate-simulator:input:v1'
export const FIELDS: (keyof SimInput)[] = [
  'initialYen',
  'monthlyTsumitateYen',
  'monthlyGrowthYen',
  'years',
  'annualReturnPct',
]

export function toInput(obj: unknown): SimInput {
  const o = obj as Record<string, unknown>
  if (!o || typeof o !== 'object') throw new Error('ファイルの形式が不正です。')
  for (const k of FIELDS) {
    if (typeof o[k] !== 'number' || !Number.isFinite(o[k] as number)) {
      throw new Error(`インポートしたファイルの形式が不正です（${k} が数値ではありません）。`)
    }
  }
  return Object.fromEntries(FIELDS.map((k) => [k, o[k]])) as unknown as SimInput
}

export function saveInput(i: SimInput): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(i))
  } catch {
    // ストレージ使用不可でも致命的にしない
  }
}

export function loadInput(): SimInput | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? toInput(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function jsonBlob(i: SimInput): Blob {
  return new Blob([JSON.stringify(i, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function parseJsonText(text: string): SimInput {
  return toInput(JSON.parse(text.replace(/^﻿/, '')))
}
