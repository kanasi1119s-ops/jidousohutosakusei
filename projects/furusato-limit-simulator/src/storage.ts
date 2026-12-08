import { validateInput, DEFAULT_INPUT, type SimulatorInput } from './calc'

const STORAGE_KEY = 'furusato-limit-simulator:input:v1'

export function saveInput(input: SimulatorInput): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(input))
  } catch {
    // ストレージ使用不可でも致命的にしない
  }
}

export function parseInputFromJsonText(text: string): SimulatorInput {
  const clean = text.replace(/^﻿/, '')
  const parsed = JSON.parse(clean)
  if (typeof parsed !== 'object' || parsed === null) throw new Error('インポートしたファイルの形式が不正です。')
  const merged: SimulatorInput = { ...DEFAULT_INPUT }
  for (const key of Object.keys(DEFAULT_INPUT) as (keyof SimulatorInput)[]) {
    if (key in parsed) (merged as unknown as Record<string, unknown>)[key] = parsed[key]
  }
  const errors = validateInput(merged)
  if (errors.length > 0) throw new Error('インポートしたファイルの内容が不正です: ' + errors[0])
  return merged
}

export function loadInput(): SimulatorInput | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parseInputFromJsonText(raw) : null
  } catch {
    return null
  }
}

export function inputToJsonBlob(input: SimulatorInput): Blob {
  return new Blob([JSON.stringify(input, null, 2)], { type: 'application/json;charset=utf-8' })
}
