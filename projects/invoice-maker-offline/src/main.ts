import './style.css'
import { computeDocument } from './calc'
import { DOC_TYPE_LABEL, buildItemsCsvBlob, parseItemsCsv, safeFileName } from './csv'
import { h } from './dom'
import { documentWarnings, renderPreview } from './render'
import {
  appDataToJsonBlob,
  clearAppData,
  emptyDoc,
  emptyItem,
  loadAppData,
  newId,
  parseAppDataText,
  saveAppData,
} from './storage'
import type { AppData, DocState, Issuer, TaxRate } from './types'

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id)
  if (!el) throw new Error(`#${id} not found`)
  return el as T
}

let data: AppData = loadAppData()

function setStatus(msg: string): void {
  $('status').textContent = msg
}

function persist(): void {
  if (!saveAppData(data)) setStatus('ブラウザの保存領域に書き込めませんでした。バックアップ（JSON）を保存してください。')
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const issuerFields: Array<[string, keyof Issuer]> = [
  ['issuerName', 'name'],
  ['issuerPostal', 'postal'],
  ['issuerAddress', 'address'],
  ['issuerTel', 'tel'],
  ['issuerEmail', 'email'],
  ['registrationNumber', 'registrationNumber'],
  ['bankInfo', 'bankInfo'],
]
const docTextFields = ['number', 'issueDate', 'dueDate', 'clientName', 'subject', 'notes'] as const
const docSelectFields = ['docType', 'honorific', 'priceMode', 'rounding'] as const

function fillForm(): void {
  for (const [id, key] of issuerFields) $<HTMLInputElement>(id).value = data.issuer[key]
  for (const k of docTextFields) $<HTMLInputElement>(k).value = data.current[k]
  for (const k of docSelectFields) $<HTMLSelectElement>(k).value = data.current[k]
  $<HTMLInputElement>('withholding').checked = data.current.withholding
  renderItemRows()
  updateVisibility()
}

function updateVisibility(): void {
  const isInvoice = data.current.docType === 'invoice'
  $('dueDateField').classList.toggle('hidden', !isInvoice)
  $('withholdingField').classList.toggle('hidden', !isInvoice)
}

function renderItemRows(): void {
  const body = $('items-body')
  body.replaceChildren()
  data.current.items.forEach((item, idx) => {
    const name = h('input', { type: 'text', 'aria-label': `明細${idx + 1} 品名`, maxlength: '300', class: 'it-name' }) as HTMLInputElement
    const qty = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': `明細${idx + 1} 数量`, class: 'it-qty' }) as HTMLInputElement
    const price = h('input', { type: 'text', inputmode: 'numeric', 'aria-label': `明細${idx + 1} 単価`, class: 'it-price' }) as HTMLInputElement
    const rate = h(
      'select',
      { 'aria-label': `明細${idx + 1} 税率`, class: 'it-rate' },
      h('option', { value: '10' }, '10%'),
      h('option', { value: '8' }, '8%(軽減)'),
      h('option', { value: '0' }, '対象外'),
    ) as HTMLSelectElement
    const del = h('button', { type: 'button', class: 'icon-btn', 'aria-label': `明細${idx + 1}を削除` }, '✕') as HTMLButtonElement
    name.value = item.name
    qty.value = item.qty
    price.value = item.unitPrice
    rate.value = item.taxRate
    name.addEventListener('input', () => { item.name = name.value; onChange() })
    qty.addEventListener('input', () => { item.qty = qty.value; onChange() })
    price.addEventListener('input', () => { item.unitPrice = price.value; onChange() })
    rate.addEventListener('change', () => { item.taxRate = rate.value as TaxRate; onChange() })
    del.addEventListener('click', () => {
      data.current.items.splice(idx, 1)
      if (data.current.items.length === 0) data.current.items.push(emptyItem())
      renderItemRows()
      onChange()
    })
    body.append(
      h('tr', {}, h('td', {}, name), h('td', {}, qty), h('td', {}, price), h('td', {}, rate), h('td', {}, del)),
    )
  })
}

function renderSavedList(): void {
  const list = $('saved-list')
  list.replaceChildren()
  if (data.saved.length === 0) {
    list.append(h('li', { class: 'empty' }, '保存した書類はまだありません。'))
    return
  }
  for (const s of data.saved) {
    const label = `${DOC_TYPE_LABEL[s.doc.docType]} ${s.doc.number} / ${s.doc.clientName || '(宛名なし)'} / ${s.doc.issueDate}`
    const open = h('button', { type: 'button', class: 'secondary', 'data-action': 'open' }, '開く') as HTMLButtonElement
    const del = h('button', { type: 'button', class: 'danger', 'data-action': 'delete' }, '削除') as HTMLButtonElement
    open.addEventListener('click', () => {
      data.current = JSON.parse(JSON.stringify(s.doc)) as DocState
      data.current.items = data.current.items.map((it) => ({ ...it, id: newId() }))
      fillForm()
      onChange()
      setStatus('保存した書類を開きました。')
    })
    del.addEventListener('click', () => {
      data.saved = data.saved.filter((x) => x.id !== s.id)
      persist()
      renderSavedList()
    })
    list.append(h('li', {}, h('span', { class: 'saved-label' }, label), open, del))
  }
}

function onChange(): void {
  const c = computeDocument(data.current)
  const errors = $('errors')
  errors.replaceChildren(...c.errors.map((e) => h('p', {}, e)))
  const warnings = $('warnings')
  warnings.replaceChildren(...documentWarnings(data.current, data.issuer).map((w) => h('p', {}, w)))
  renderPreview($('preview'), data.current, data.issuer)
  persist()
}

for (const [id, key] of issuerFields) {
  $<HTMLInputElement>(id).addEventListener('input', (e) => {
    data.issuer[key] = (e.target as HTMLInputElement).value
    onChange()
  })
}
for (const k of docTextFields) {
  $<HTMLInputElement>(k).addEventListener('input', (e) => {
    data.current[k] = (e.target as HTMLInputElement).value
    onChange()
  })
}
for (const k of docSelectFields) {
  $<HTMLSelectElement>(k).addEventListener('change', (e) => {
    ;(data.current as unknown as Record<string, string>)[k] = (e.target as HTMLSelectElement).value
    updateVisibility()
    onChange()
  })
}
$<HTMLInputElement>('withholding').addEventListener('change', (e) => {
  data.current.withholding = (e.target as HTMLInputElement).checked
  onChange()
})
$('editor').addEventListener('submit', (e) => e.preventDefault())

$('add-item').addEventListener('click', () => {
  data.current.items.push(emptyItem())
  renderItemRows()
  onChange()
})

$('print').addEventListener('click', () => {
  const c = computeDocument(data.current)
  if (c.errors.length > 0) {
    setStatus('入力エラーがあるため、印刷前に修正してください。')
    return
  }
  // PDF保存時の既定ファイル名が文字化けしないよう、印刷中だけ英数字のタイトルにする
  const original = document.title
  document.title = safeFileName(data.current, 'pdf').replace(/\.pdf$/, '')
  const restore = () => {
    document.title = original
    window.removeEventListener('afterprint', restore)
  }
  window.addEventListener('afterprint', restore)
  window.print()
  setTimeout(restore, 1000)
})

$('export-csv').addEventListener('click', () => {
  const c = computeDocument(data.current)
  if (c.errors.length > 0) {
    setStatus('入力エラーがあるため、CSVを保存できません。')
    return
  }
  downloadBlob(buildItemsCsvBlob(data.current), safeFileName(data.current, 'csv'))
  setStatus('CSVを保存しました（Excelで開いても文字化けしないBOM付きUTF-8）。')
})

$('save-doc').addEventListener('click', () => {
  const copy = JSON.parse(JSON.stringify(data.current)) as DocState
  data.saved.unshift({ id: newId(), savedAt: new Date().toISOString(), doc: copy })
  if (data.saved.length > 500) data.saved.length = 500
  persist()
  renderSavedList()
  setStatus('履歴に保存しました。')
})

$('new-doc').addEventListener('click', () => {
  const keep = data.current
  const fresh = emptyDoc()
  fresh.docType = keep.docType
  fresh.priceMode = keep.priceMode
  fresh.rounding = keep.rounding
  data.current = fresh
  fillForm()
  onChange()
  setStatus('新しい書類を開始しました（発行者情報は引き継がれます）。')
})

$('export-json').addEventListener('click', () => {
  downloadBlob(appDataToJsonBlob(data), `invoice-maker-backup-${new Date().toISOString().slice(0, 10)}.json`)
  setStatus('バックアップを保存しました。')
})

$('import-json-btn').addEventListener('click', () => $('import-json').click())
$<HTMLInputElement>('import-json').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    data = parseAppDataText(await file.text())
    fillForm()
    renderSavedList()
    onChange()
    setStatus('バックアップを読み込みました。')
  } catch (err) {
    setStatus(`読み込みに失敗しました: ${(err as Error).message}`)
  }
  input.value = ''
})

$('import-csv-btn').addEventListener('click', () => $('import-csv').click())
$<HTMLInputElement>('import-csv').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    data.current.items = parseItemsCsv(await file.text())
    renderItemRows()
    onChange()
    setStatus('明細CSVを取り込みました。')
  } catch (err) {
    setStatus(`CSVの取り込みに失敗しました: ${(err as Error).message}`)
  }
  input.value = ''
})

$('clear-data').addEventListener('click', () => {
  if (!window.confirm('この端末に保存されたすべてのデータ（発行者情報・履歴）を削除します。よろしいですか？')) return
  clearAppData()
  data = loadAppData()
  fillForm()
  renderSavedList()
  onChange()
  setStatus('すべてのデータを削除しました。')
})

fillForm()
renderSavedList()
onChange()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 登録に失敗しても通常利用は継続できる
    })
  })
}
