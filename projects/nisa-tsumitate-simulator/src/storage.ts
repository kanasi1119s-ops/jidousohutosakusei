import type { SimInput } from './calc'

const KEY = 'nisa-tsumitate-simulator:input:v1'
const FIELDS = ['monthlyYen', 'initialYen', 'annualRatePct', 'years'] as const

function isInput(v: unknown): v is SimInput {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return FIELDS.every((k) => typeof o[k] === 'number' && Number.isFinite(o[k] as number))
}

export function saveInput(input: SimInput): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(input))
  } catch {
    // ストレージ不可でも致命的にしない
  }
}

export function loadInput(): SimInput | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isInput(parsed) ? pick(parsed) : null
  } catch {
    return null
  }
}

function pick(v: SimInput): SimInput {
  return { monthlyYen: v.monthlyYen, initialYen: v.initialYen, annualRatePct: v.annualRatePct, years: v.years }
}

export function inputToJsonBlob(input: SimInput): Blob {
  return new Blob([JSON.stringify(input, null, 2)], { type: 'application/json;charset=utf-8' })
}

export function parseInputFromJsonText(text: string): SimInput {
  let parsed: unknown
  try {
    parsed = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    throw new Error('インポートしたファイルがJSONとして読み取れません。')
  }
  if (!isInput(parsed)) {
    throw new Error('インポートしたファイルの形式が不正です（必要な項目が数値ではありません）。')
  }
  return pick(parsed)
}
