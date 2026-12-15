import { beforeEach, describe, expect, it } from 'vitest'
import { normalizeRegistrationNumber, isValidRegistrationNumber, parseInteger, parseQuantityCenti } from './normalize'
import {
  appDataToJsonBlob,
  emptyAppData,
  loadAppData,
  parseAppDataText,
  saveAppData,
  sanitizeAppData,
} from './storage'

beforeEach(() => localStorage.clear())

function blobText(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsText(b, 'utf-8')
  })
}

describe('保存と復元', () => {
  it('保存したデータを読み戻せる', () => {
    const d = emptyAppData()
    d.issuer.name = '山田デザイン事務所'
    d.current.clientName = '株式会社サンプル'
    expect(saveAppData(d)).toBe(true)
    const loaded = loadAppData()
    expect(loaded.issuer.name).toBe('山田デザイン事務所')
    expect(loaded.current.clientName).toBe('株式会社サンプル')
  })
  it('壊れたデータは初期値に戻る', () => {
    localStorage.setItem('invoice-maker-offline:data:v1', '{not json')
    expect(loadAppData().saved).toEqual([])
  })
})

describe('JSONバックアップ', () => {
  it('JSONの往復ができ、BOM付きでも読める', async () => {
    const d = emptyAppData()
    d.issuer.name = '日本語の名前'
    const text = await blobText(appDataToJsonBlob(d))
    expect(parseAppDataText(text).issuer.name).toBe('日本語の名前')
    expect(parseAppDataText('\uFEFF' + text).issuer.name).toBe('日本語の名前')
  })
  it('不正な形式は拒否し、不正な値は安全な値に置き換える', () => {
    expect(() => parseAppDataText('[]')).toThrow()
    expect(() => parseAppDataText('{"version":2}')).toThrow()
    expect(() => parseAppDataText('abc')).toThrow()
    const s = sanitizeAppData({ version: 1, issuer: { name: 123 }, current: { docType: 'hack', items: [{ taxRate: '99' }] } })
    expect(s.issuer.name).toBe('')
    expect(s.current.docType).toBe('invoice')
    expect(s.current.items[0].taxRate).toBe('10')
  })
})

describe('数値・登録番号の正規化', () => {
  it('全角・カンマ・円記号を扱う', () => {
    expect(parseInteger('￥１，２３４円')).toEqual({ ok: true, value: 1234 })
    expect(parseInteger('－５００')).toEqual({ ok: true, value: -500 })
    expect(parseInteger('1.5').ok).toBe(false)
    expect(parseQuantityCenti('２．５')).toEqual({ ok: true, value: 250 })
    expect(parseQuantityCenti('-1').ok).toBe(false)
  })
  it('登録番号の正規化と検証', () => {
    expect(normalizeRegistrationNumber('ｔ１２３４-５６７８-９０１２-３')).toBe('T1234567890123')
    expect(isValidRegistrationNumber('T1234567890123')).toBe(true)
    expect(isValidRegistrationNumber('T123')).toBe(false)
    expect(isValidRegistrationNumber('1234567890123')).toBe(false)
  })
})
