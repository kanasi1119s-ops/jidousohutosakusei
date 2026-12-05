import './style.css'
import {
  calcTotals,
  emptyInvoice,
  parseNumber,
  RATE_LABEL,
  validateInvoice,
  type Invoice,
  type TaxRate,
} from './invoice'
import { buildInvoiceCsv, csvBlob, safeFileName } from './csv'
import { dataJsonBlob, loadData, parseAppData, saveData, sanitizeInvoice, type AppData } from './storage'

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`

const loaded = loadData()
let state: AppData = loaded ?? { version: 1, current: emptyInvoice(todayIso()), saved: [] }

function h(tag: string, attrs: Record<string, string> = {}, ...children: (string | Node)[]): HTMLElement {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  for (const c of children) e.append(c)
  return e
}

// ---------- フォーム <-> 状態 ----------
function readItemsFromDom(): Invoice['items'] {
  return Array.from(document.querySelectorAll<HTMLElement>('.item-row')).map((row) => ({
    name: row.querySelector<HTMLInputElement>('.it-name')!.value,
    qty: parseNumber(row.querySelector<HTMLInputElement>('.it-qty')!.value),
    unitPriceYen: parseNumber(row.querySelector<HTMLInputElement>('.it-price')!.value),
    taxRate: Number(row.querySelector<HTMLSelectElement>('.it-rate')!.value) as TaxRate,
  }))
}

function readForm(): Invoice {
  return {
    number: $<HTMLInputElement>('invNumber').value,
    issueDate: $<HTMLInputElement>('issueDate').value,
    dueDate: $<HTMLInputElement>('dueDate').value,
    tradeDate: $<HTMLInputElement>('tradeDate').value,
    clientName: $<HTMLInputElement>('clientName').value,
    issuer: {
      name: $<HTMLInputElement>('issuerName').value,
      address: $<HTMLInputElement>('issuerAddress').value,
      registrationNumber: $<HTMLInputElement>('regNo').value.normalize('NFKC').trim(),
      contact: $<HTMLInputElement>('issuerContact').value,
      bank: $<HTMLTextAreaElement>('bank').value,
    },
    items: readItemsFromDom(),
    priceMode: $<HTMLSelectElement>('priceMode').value === 'inclusive' ? 'inclusive' : 'exclusive',
    rounding: ($<HTMLSelectElement>('rounding').value as Invoice['rounding']) || 'floor',
    withholding: $<HTMLInputElement>('withholding').checked,
    note: $<HTMLTextAreaElement>('note').value,
  }
}

function buildItemRow(it: Invoice['items'][number]): HTMLElement {
  const num = (v: number) => (Number.isFinite(v) ? String(v) : '')
  const rate = h('select', { class: 'it-rate', 'aria-label': '税率' })
  ;([10, 8, 0] as TaxRate[]).forEach((r) => {
    const o = h('option', { value: String(r) }, RATE_LABEL[r]) as HTMLOptionElement
    if (r === it.taxRate) o.selected = true
    rate.append(o)
  })
  const name = h('input', { class: 'it-name', 'aria-label': '品名', placeholder: '品名' }) as HTMLInputElement
  name.value = it.name
  const qty = h('input', { class: 'it-qty', 'aria-label': '数量', inputmode: 'decimal', placeholder: '数量' }) as HTMLInputElement
  qty.value = num(it.qty)
  const price = h('input', { class: 'it-price', 'aria-label': '単価', inputmode: 'decimal', placeholder: '単価(円)' }) as HTMLInputElement
  price.value = num(it.unitPriceYen)
  const del = h('button', { type: 'button', class: 'it-del', 'aria-label': '明細を削除' }, '削除')
  del.addEventListener('click', () => {
    del.closest('.item-row')?.remove()
    update()
  })
  return h('div', { class: 'item-row' }, name, qty, price, rate, del)
}

function writeForm(inv: Invoice): void {
  $<HTMLInputElement>('invNumber').value = inv.number
  $<HTMLInputElement>('issueDate').value = inv.issueDate
  $<HTMLInputElement>('dueDate').value = inv.dueDate
  $<HTMLInputElement>('tradeDate').value = inv.tradeDate
  $<HTMLInputElement>('clientName').value = inv.clientName
  $<HTMLInputElement>('issuerName').value = inv.issuer.name
  $<HTMLInputElement>('issuerAddress').value = inv.issuer.address
  $<HTMLInputElement>('regNo').value = inv.issuer.registrationNumber
  $<HTMLInputElement>('issuerContact').value = inv.issuer.contact
  $<HTMLTextAreaElement>('bank').value = inv.issuer.bank
  $<HTMLSelectElement>('priceMode').value = inv.priceMode
  $<HTMLSelectElement>('rounding').value = inv.rounding
  $<HTMLInputElement>('withholding').checked = inv.withholding
  $<HTMLTextAreaElement>('note').value = inv.note
  const box = $('items')
  box.replaceChildren(...inv.items.map(buildItemRow))
}

// ---------- プレビュー ----------
function td(text: string, cls = ''): HTMLElement {
  return h('td', cls ? { class: cls } : {}, text)
}

function renderPreview(inv: Invoice): void {
  const t = calcTotals(inv)
  const p = $('preview')
  const reduced = inv.items.some((i) => i.taxRate === 8)
  const issuerLines = [inv.issuer.name, inv.issuer.address, inv.issuer.contact]
    .filter(Boolean)
    .map((s) => h('div', {}, s))
  const reg = inv.issuer.registrationNumber
    ? h('div', { class: 'reg' }, `登録番号: ${inv.issuer.registrationNumber}`)
    : h('div', { class: 'reg muted' }, '（登録番号なし）')

  const head = h('tr', {}, ...['品名', '数量', '単価', '税率', '金額'].map((x) => h('th', {}, x)))
  const body = inv.items.map((it, i) =>
    h('tr', {}, td(it.name + (it.taxRate === 8 ? ' ※' : '')), td(Number.isFinite(it.qty) ? String(it.qty) : '-', 'r'),
      td(Number.isFinite(it.unitPriceYen) ? yen(it.unitPriceYen) : '-', 'r'), td(it.taxRate === 0 ? '非課税' : `${it.taxRate}%`, 'r'), td(yen(t.lines[i] ?? 0), 'r')),
  )
  const sumHead = h('tr', {}, ...['税率区分', '税抜金額', '消費税額', '税込金額'].map((x) => h('th', {}, x)))
  const sumBody = t.byRate.map((r) =>
    h('tr', {}, td(RATE_LABEL[r.rate]), td(yen(r.netYen), 'r'), td(yen(r.taxYen), 'r'), td(yen(r.grossYen), 'r')),
  )

  const kids: (HTMLElement | null)[] = [
    h('h2', { class: 'doc-title' }, '請求書'),
    h('div', { class: 'doc-meta' },
      h('div', {}, `請求書番号: ${inv.number || '-'}`),
      h('div', {}, `発行日: ${inv.issueDate || '-'}`),
      h('div', {}, `取引年月日: ${inv.tradeDate || '-'}`)),
    h('div', { class: 'doc-parties' },
      h('div', { class: 'client' }, `${inv.clientName || '（請求先）'} 御中`),
      h('div', { class: 'issuer' }, ...issuerLines, reg)),
    h('p', { class: 'doc-total' }, `ご請求金額（税込）: ${yen(t.payableYen)}`),
    inv.dueDate ? h('p', {}, `お支払期限: ${inv.dueDate}`) : null,
    h('table', { class: 'doc-table', id: 'doc-items' }, h('thead', {}, head), h('tbody', {}, ...body)),
    reduced ? h('p', { class: 'muted small' }, '※ は軽減税率（8%）対象品目です。') : null,
    h('table', { class: 'doc-table', id: 'doc-summary' }, h('thead', {}, sumHead), h('tbody', {}, ...sumBody)),
    h('table', { class: 'doc-table totals' }, h('tbody', {},
      h('tr', {}, h('th', {}, '合計（税込）'), td(yen(t.grossYen), 'r')),
      inv.withholding ? h('tr', {}, h('th', {}, '源泉徴収税額'), td(`-${yen(t.withholdingYen)}`, 'r')) : null as unknown as HTMLElement,
      h('tr', { class: 'grand' }, h('th', {}, 'ご請求額'), td(yen(t.payableYen), 'r', )))),
    inv.issuer.bank ? h('div', { class: 'doc-box' }, h('strong', {}, '振込先'), h('div', { class: 'pre' }, inv.issuer.bank)) : null,
    inv.note ? h('div', { class: 'doc-box' }, h('strong', {}, '備考'), h('div', { class: 'pre' }, inv.note)) : null,
  ]
  p.replaceChildren(...(kids.filter(Boolean) as HTMLElement[]))
}

// ---------- 更新・保存 ----------
function showErrors(errors: string[]): void {
  $('errors').replaceChildren(...errors.map((e) => h('div', {}, e)))
}

function update(): void {
  const inv = readForm()
  state.current = inv
  saveData(state)
  renderPreview(inv)
  showErrors(validateInvoice(inv))
}

function renderSaved(): void {
  const ul = $('savedList')
  ul.replaceChildren(
    ...state.saved.map((inv, i) => {
      const label = `${inv.number || '(番号なし)'} / ${inv.clientName || '(請求先なし)'} / ${inv.issueDate}`
      const load = h('button', { type: 'button', class: 'saved-load' }, '開く')
      const del = h('button', { type: 'button', class: 'saved-del' }, '削除')
      load.addEventListener('click', () => {
        state.current = sanitizeInvoice(inv)
        writeForm(state.current)
        update()
      })
      del.addEventListener('click', () => {
        state.saved.splice(i, 1)
        saveData(state)
        renderSaved()
      })
      return h('li', {}, h('span', {}, label), load, del)
    }),
  )
  if (state.saved.length === 0) ul.replaceChildren(h('li', { class: 'muted' }, 'まだ保存した請求書はありません。'))
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = h('a', { href: url, download: name }) as HTMLAnchorElement
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function init(): void {
  writeForm(state.current)
  renderSaved()
  update()

  $('form').addEventListener('input', update)
  $('form').addEventListener('change', update)
  $('form').addEventListener('submit', (e) => e.preventDefault())
  $('addItem').addEventListener('click', () => {
    $('items').append(buildItemRow({ name: '', qty: 1, unitPriceYen: 0, taxRate: 10 }))
    update()
  })
  $('print').addEventListener('click', () => {
    const errs = validateInvoice(readForm())
    if (errs.length) {
      showErrors(errs)
      return
    }
    window.print()
  })
  $('csv').addEventListener('click', () => {
    const inv = readForm()
    download(csvBlob(buildInvoiceCsv(inv)), safeFileName(inv.number, 'csv', inv.issueDate))
  })
  $('saveInvoice').addEventListener('click', () => {
    const inv = readForm()
    const errs = validateInvoice(inv)
    if (errs.length) {
      showErrors(errs)
      return
    }
    const idx = state.saved.findIndex((s) => s.number && s.number === inv.number)
    if (idx >= 0) state.saved[idx] = inv
    else state.saved.unshift(inv)
    saveData(state)
    renderSaved()
  })
  $('newInvoice').addEventListener('click', () => {
    const keep = readForm().issuer
    state.current = { ...emptyInvoice(todayIso()), issuer: keep }
    writeForm(state.current)
    update()
  })
  $('exportJson').addEventListener('click', () => {
    update()
    download(dataJsonBlob(state), `invoice-maker-backup-${todayIso()}.json`)
  })
  $<HTMLInputElement>('importJson').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    const msg = $('importMsg')
    if (!file) return
    try {
      state = parseAppData(await file.text())
      writeForm(state.current)
      renderSaved()
      update()
      msg.textContent = `インポートしました（保存済み請求書 ${state.saved.length} 件）。`
    } catch (err) {
      msg.textContent = err instanceof Error ? err.message : 'インポートに失敗しました。'
    }
    input.value = ''
  })

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  }
}

init()
