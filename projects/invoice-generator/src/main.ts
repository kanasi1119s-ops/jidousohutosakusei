import './style.css'
import {
  computeTotals,
  formatYen,
  isValidRegistrationNumber,
  normalizeRegistrationNumber,
  parseNumberInput,
  type InvoiceItem,
} from './calc'
import { buildInvoiceCsv, buildInvoiceListCsv, csvBlob, csvFileName, safeFileStem } from './csv'
import {
  emptyInvoice,
  emptyItem,
  formatDateJa,
  parseAppData,
  todayIso,
  validateInvoice,
  type AppData,
  type Invoice,
} from './model'
import { dataToJsonBlob, loadData, saveData } from './storage'

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

let data: AppData = loadData()
let inv: Invoice = emptyInvoice(data.issuer)

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (string | Node)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  for (const c of children) el.append(c)
  return el
}

function setStatus(msg: string): void {
  $('status').textContent = msg
}

function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 入力途中の NaN 等を0扱いにして計算・プレビューを壊さないようにする。 */
function safeItems(items: InvoiceItem[]): InvoiceItem[] {
  return items.map((it) => ({
    ...it,
    quantity: Number.isFinite(it.quantity) ? it.quantity : 0,
    unitPriceYen: Number.isFinite(it.unitPriceYen) ? it.unitPriceYen : 0,
  }))
}

function showErrors(errors: string[]): void {
  const box = $('errors')
  box.replaceChildren()
  if (errors.length === 0) {
    box.hidden = true
    return
  }
  box.hidden = false
  const ul = h('ul')
  for (const e of errors) ul.append(h('li', {}, e))
  box.append(ul)
}

// ---------- フォーム <-> 状態 ----------
function fillForm(): void {
  ;($('issuerName') as HTMLInputElement).value = inv.issuer.name
  ;($('issuerReg') as HTMLInputElement).value = inv.issuer.registrationNumber
  ;($('issuerAddress') as HTMLInputElement).value = inv.issuer.address
  ;($('issuerContact') as HTMLInputElement).value = inv.issuer.contact
  ;($('issuerBank') as HTMLTextAreaElement).value = inv.issuer.bank
  ;($('clientName') as HTMLInputElement).value = inv.clientName
  ;($('honorific') as HTMLSelectElement).value = inv.honorific
  ;($('invoiceNumber') as HTMLInputElement).value = inv.invoiceNumber
  ;($('issueDate') as HTMLInputElement).value = inv.issueDate
  ;($('dueDate') as HTMLInputElement).value = inv.dueDate
  ;($('priceMode') as HTMLSelectElement).value = inv.priceMode
  ;($('rounding') as HTMLSelectElement).value = inv.rounding
  ;($('notes') as HTMLTextAreaElement).value = inv.notes
  renderItems()
}

function readForm(): void {
  inv.issuer.name = ($('issuerName') as HTMLInputElement).value
  inv.issuer.registrationNumber = normalizeRegistrationNumber(($('issuerReg') as HTMLInputElement).value)
  inv.issuer.address = ($('issuerAddress') as HTMLInputElement).value
  inv.issuer.contact = ($('issuerContact') as HTMLInputElement).value
  inv.issuer.bank = ($('issuerBank') as HTMLTextAreaElement).value
  inv.clientName = ($('clientName') as HTMLInputElement).value
  inv.honorific = ($('honorific') as HTMLSelectElement).value as Invoice['honorific']
  inv.invoiceNumber = ($('invoiceNumber') as HTMLInputElement).value
  inv.issueDate = ($('issueDate') as HTMLInputElement).value
  inv.dueDate = ($('dueDate') as HTMLInputElement).value
  inv.priceMode = ($('priceMode') as HTMLSelectElement).value as Invoice['priceMode']
  inv.rounding = ($('rounding') as HTMLSelectElement).value as Invoice['rounding']
  inv.notes = ($('notes') as HTMLTextAreaElement).value
  // 発行者情報は次回以降の入力省力化のため即時保存
  data.issuer = { ...inv.issuer }
  saveData(data)
}

function renderItems(): void {
  const box = $('items')
  box.replaceChildren()
  inv.items.forEach((it, i) => {
    const desc = h('input', { id: `item-desc-${i}`, autocomplete: 'off' })
    desc.value = it.description
    const qty = h('input', { id: `item-qty-${i}`, inputmode: 'decimal', autocomplete: 'off' })
    qty.value = Number.isFinite(it.quantity) ? String(it.quantity) : ''
    const price = h('input', { id: `item-price-${i}`, inputmode: 'decimal', autocomplete: 'off' })
    price.value = Number.isFinite(it.unitPriceYen) ? String(it.unitPriceYen) : ''
    const rate = h('select', { id: `item-rate-${i}` }, h('option', { value: '10' }, '10%'), h('option', { value: '8' }, '8%（軽減）'))
    rate.value = String(it.taxRate)
    const rm = h('button', { type: 'button', id: `item-remove-${i}`, 'aria-label': `明細${i + 1}を削除` }, '削除')
    desc.addEventListener('input', () => {
      it.description = desc.value
      renderPreview()
    })
    qty.addEventListener('input', () => {
      it.quantity = parseNumberInput(qty.value)
      renderPreview()
    })
    price.addEventListener('input', () => {
      it.unitPriceYen = parseNumberInput(price.value)
      renderPreview()
    })
    rate.addEventListener('change', () => {
      it.taxRate = rate.value === '8' ? 8 : 10
      renderPreview()
    })
    rm.addEventListener('click', () => {
      inv.items.splice(i, 1)
      renderItems()
      renderPreview()
    })
    box.append(
      h(
        'div',
        { class: 'item-row' },
        h('label', { class: 'item-desc' }, '品名', desc),
        h('label', {}, '数量', qty),
        h('label', {}, inv.priceMode === 'inclusive' ? '単価(税込)' : '単価(税抜)', price),
        h('label', {}, '税率', rate),
        rm,
      ),
    )
  })
}

// ---------- プレビュー（請求書本体） ----------
function renderPreview(): void {
  const items = safeItems(inv.items)
  const t = computeTotals(items, inv.priceMode, inv.rounding)
  const regOk = isValidRegistrationNumber(inv.issuer.registrationNumber)
  const doc = $('preview')
  doc.replaceChildren()

  const issuerLines: (string | Node)[] = [h('strong', {}, inv.issuer.name || '（発行者名）')]
  if (inv.issuer.address) issuerLines.push(h('div', { class: 'pre' }, inv.issuer.address))
  if (inv.issuer.contact) issuerLines.push(h('div', { class: 'pre' }, inv.issuer.contact))
  issuerLines.push(
    h('div', { id: 'doc-reg' }, regOk ? `登録番号: ${normalizeRegistrationNumber(inv.issuer.registrationNumber)}` : ''),
  )

  const metaLines: (string | Node)[] = [
    h('div', {}, `請求書番号: ${inv.invoiceNumber || '-'}`),
    h('div', {}, `請求日: ${formatDateJa(inv.issueDate) || '-'}`),
  ]
  if (inv.dueDate) metaLines.push(h('div', {}, `支払期限: ${formatDateJa(inv.dueDate)}`))

  doc.append(
    h('h2', {}, '請求書'),
    h(
      'div',
      { class: 'head' },
      h('div', {}, h('div', { class: 'client' }, `${inv.clientName || '（請求先）'} ${inv.honorific}`)),
      h('div', { class: 'meta-block' }, ...metaLines),
    ),
    h('p', {}, '下記のとおり、ご請求申し上げます。'),
    h('div', { class: 'total-line', id: 'doc-total' }, `ご請求金額（税込）: ${formatYen(t.totalYen)}`),
  )

  const body = h('tbody')
  items.forEach((it, i) => {
    body.append(
      h(
        'tr',
        {},
        h('td', {}, it.description || '（品名）'),
        h('td', { class: 'num' }, String(it.quantity)),
        h('td', { class: 'num' }, formatYen(Math.round(it.unitPriceYen))),
        h('td', { class: 'num' }, it.taxRate === 8 ? '8%（軽減）' : '10%'),
        h('td', { class: 'num' }, formatYen(t.lineAmounts[i])),
      ),
    )
  })
  const priceLabel = inv.priceMode === 'inclusive' ? '単価(税込)' : '単価(税抜)'
  const amountLabel = inv.priceMode === 'inclusive' ? '金額(税込)' : '金額(税抜)'
  doc.append(
    h(
      'table',
      { id: 'doc-items' },
      h('thead', {}, h('tr', {}, h('th', {}, '品名'), h('th', { class: 'num' }, '数量'), h('th', { class: 'num' }, priceLabel), h('th', { class: 'num' }, '税率'), h('th', { class: 'num' }, amountLabel))),
      body,
    ),
  )

  const sumBody = h('tbody')
  for (const r of t.byRate) {
    sumBody.append(
      h(
        'tr',
        {},
        h('td', {}, `${r.rate}%対象${r.rate === 8 ? '（軽減税率）' : ''}`),
        h('td', { class: 'num' }, formatYen(r.subtotalYen)),
        h('td', { class: 'num' }, formatYen(r.taxYen)),
        h('td', { class: 'num' }, formatYen(r.totalYen)),
      ),
    )
  }
  sumBody.append(
    h('tr', {}, h('th', {}, '合計'), h('th', { class: 'num' }, formatYen(t.subtotalYen)), h('th', { class: 'num' }, formatYen(t.taxYen)), h('th', { class: 'num' }, formatYen(t.totalYen))),
  )
  doc.append(
    h(
      'table',
      { id: 'doc-summary' },
      h('thead', {}, h('tr', {}, h('th', {}, '税率区分'), h('th', { class: 'num' }, '税抜対価'), h('th', { class: 'num' }, '消費税額'), h('th', { class: 'num' }, '税込合計'))),
      sumBody,
    ),
  )

  doc.append(h('div', { class: 'issuer' }, ...issuerLines))
  if (inv.issuer.bank) doc.append(h('div', { class: 'pre small' }, '振込先:\n' + inv.issuer.bank))
  if (inv.notes) doc.append(h('div', { class: 'pre small' }, '備考:\n' + inv.notes))
  if (!regOk) {
    doc.append(h('p', { class: 'small', id: 'doc-noreg' }, '※ 登録番号が未入力のため、この書面は適格請求書（インボイス）としての記載事項を満たしません。'))
  }
}

// ---------- 保存済み一覧 ----------
function renderSaved(): void {
  const ul = $('saved-list')
  ul.replaceChildren()
  if (data.invoices.length === 0) {
    ul.append(h('li', {}, h('span', { class: 'meta' }, 'まだ保存された請求書はありません。')))
    return
  }
  for (const s of [...data.invoices].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const t = computeTotals(safeItems(s.items), s.priceMode, s.rounding)
    const open = h('button', { type: 'button', class: 'open' }, '開く')
    const del = h('button', { type: 'button', class: 'delete' }, '削除')
    open.addEventListener('click', () => {
      inv = JSON.parse(JSON.stringify(s)) as Invoice
      fillForm()
      showErrors([])
      renderPreview()
      setStatus('保存済みの請求書を開きました。')
    })
    del.addEventListener('click', () => {
      if (!confirm('この請求書を削除しますか？')) return
      data.invoices = data.invoices.filter((x) => x.id !== s.id)
      saveData(data)
      renderSaved()
      setStatus('削除しました。')
    })
    ul.append(
      h(
        'li',
        {},
        h('span', { class: 'meta' }, `${s.invoiceNumber || '(番号なし)'} / ${s.clientName || '(請求先なし)'} / ${formatYen(t.totalYen)}`),
        open,
        del,
      ),
    )
  }
}

// ---------- 操作 ----------
function checkOrShow(): boolean {
  readForm()
  const errors = validateInvoice(inv)
  showErrors(errors)
  return errors.length === 0
}

function onSave(): void {
  if (!checkOrShow()) return
  inv.updatedAt = new Date().toISOString()
  const copy = JSON.parse(JSON.stringify(inv)) as Invoice
  const idx = data.invoices.findIndex((x) => x.id === inv.id)
  if (idx >= 0) data.invoices[idx] = copy
  else data.invoices.push(copy)
  saveData(data)
  renderSaved()
  setStatus('保存しました（このブラウザ内にのみ保存されます）。')
}

function onPrint(): void {
  if (!checkOrShow()) return
  const prev = document.title
  document.title = `invoice-${safeFileStem(inv.invoiceNumber)}`
  window.print()
  document.title = prev
}

function onImport(file: File): void {
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const imported = parseAppData(String(reader.result))
      data = imported
      saveData(data)
      inv = emptyInvoice(data.issuer)
      fillForm()
      renderPreview()
      renderSaved()
      showErrors([])
      setStatus(`バックアップを読み込みました（請求書${imported.invoices.length}件）。`)
    } catch (e) {
      showErrors([e instanceof Error ? e.message : '読み込みに失敗しました。'])
    }
  }
  reader.onerror = () => showErrors(['ファイルを読み込めませんでした。'])
  reader.readAsText(file, 'utf-8')
}

function init(): void {
  fillForm()
  renderPreview()
  renderSaved()
  const formIds = ['issuerName', 'issuerReg', 'issuerAddress', 'issuerContact', 'issuerBank', 'clientName', 'honorific', 'invoiceNumber', 'issueDate', 'dueDate', 'priceMode', 'rounding', 'notes']
  for (const id of formIds) {
    const el = $(id)
    const handler = () => {
      readForm()
      if (id === 'priceMode') renderItems()
      renderPreview()
    }
    el.addEventListener('input', handler)
    el.addEventListener('change', handler)
  }
  $('add-item').addEventListener('click', () => {
    inv.items.push(emptyItem())
    renderItems()
    renderPreview()
  })
  $('save').addEventListener('click', onSave)
  $('print').addEventListener('click', onPrint)
  $('new-invoice').addEventListener('click', () => {
    readForm()
    inv = emptyInvoice(data.issuer)
    fillForm()
    showErrors([])
    renderPreview()
    setStatus('新規の請求書を開始しました。')
  })
  $('export-csv').addEventListener('click', () => {
    if (!checkOrShow()) return
    download(csvBlob(buildInvoiceCsv(inv)), csvFileName('invoice', safeFileStem(inv.invoiceNumber), todayIso()))
  })
  $('export-list-csv').addEventListener('click', () => {
    download(csvBlob(buildInvoiceListCsv(data.invoices)), csvFileName('list', '', todayIso()))
  })
  $('export-json').addEventListener('click', () => {
    readForm()
    download(dataToJsonBlob(data), `invoice-generator-backup-${todayIso()}.json`)
  })
  $('import-json').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement
    const f = input.files?.[0]
    if (f) onImport(f)
    input.value = ''
  })

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 登録に失敗してもアプリ本体は動作する
    })
  }
}

init()
