import './style.css'
import { calcTotals, formatYen, RATES } from './calc'
import { buildItemsCsvBlob, safeFileName } from './csv'
import { exportJson, loadData, saveData } from './storage'
import type { AppData, Invoice, LineItem, RoundingMode, TaxRate } from './types'
import { isValidRegistrationNumber, normalizeText, parseImport, parseNumber } from './validate'

type Attrs = Record<string, string | boolean | number>

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'boolean') {
      if (v) el.setAttribute(k, '')
    } else el.setAttribute(k, String(v))
  }
  for (const c of children) el.append(typeof c === 'string' ? document.createTextNode(c) : c)
  return el
}

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function newInvoice(seq: number): Invoice {
  return {
    id: `inv-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    title: '請求書',
    number: `INV-${String(seq).padStart(4, '0')}`,
    issueDate: today(),
    dueDate: '',
    clientName: '',
    items: [{ name: '', qty: 1, unit: '式', unitPrice: 0, taxRate: 10 }],
    notes: '',
    rounding: 'floor',
    withholding: false,
    updatedAt: new Date().toISOString(),
  }
}

let data: AppData = loadData()
if (data.invoices.length === 0) data.invoices.push(newInvoice(1))
let current: Invoice = data.invoices[0]

const root = document.getElementById('app') as HTMLElement
const statusEl = h('p', { class: 'status', role: 'status', 'aria-live': 'polite', id: 'status' })
let previewEl: HTMLElement
let selectEl: HTMLSelectElement

function setStatus(msg: string, isError = false) {
  statusEl.textContent = msg
  statusEl.classList.toggle('error', isError)
}

function persist() {
  current.updatedAt = new Date().toISOString()
  if (!saveData(data)) setStatus('ブラウザへの保存に失敗しました。JSONバックアップを取得してください。', true)
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = h('a', { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function field(label: string, input: HTMLElement, hint?: string): HTMLElement {
  const wrap = h('label', { class: 'field' }, h('span', {}, label), input)
  if (hint) wrap.append(h('small', {}, hint))
  return wrap
}

function textInput(value: string, onChange: (v: string) => void, attrs: Attrs = {}): HTMLInputElement {
  const el = h('input', { type: 'text', ...attrs })
  el.value = value
  el.addEventListener('input', () => onChange(el.value))
  return el
}

function renderPreview() {
  const t = calcTotals(current)
  const iss = data.issuer
  const p = previewEl
  p.replaceChildren()
  p.append(h('h2', { class: 'pv-title' }, current.title || '請求書'))
  p.append(
    h(
      'div',
      { class: 'pv-meta' },
      h('div', {}, h('strong', {}, `${current.clientName || '（請求先未入力）'} 御中`)),
      h(
        'div',
        {},
        h('div', {}, `請求書番号: ${current.number}`),
        h('div', {}, `発行日: ${current.issueDate}`),
        h('div', {}, current.dueDate ? `お支払期限: ${current.dueDate}` : ''),
      ),
    ),
  )
  const issuerBox = h('div', { class: 'pv-issuer' }, h('strong', {}, iss.name || '（発行者名未入力）'))
  if (iss.registrationNumber) issuerBox.append(h('div', {}, `登録番号: ${normalizeText(iss.registrationNumber).toUpperCase()}`))
  if (iss.address) issuerBox.append(h('div', { class: 'pre' }, iss.address))
  if (iss.tel) issuerBox.append(h('div', {}, `TEL: ${iss.tel}`))
  p.append(issuerBox)
  p.append(h('p', { class: 'pv-total' }, `ご請求金額（税込）: `, h('strong', { id: 'pv-total-value' }, formatYen(t.total))))

  const tbody = h('tbody')
  current.items.forEach((it, i) => {
    tbody.append(
      h(
        'tr',
        {},
        h('td', {}, it.name + (it.taxRate === 8 ? ' ※' : '')),
        h('td', { class: 'num' }, `${it.qty}${it.unit}`),
        h('td', { class: 'num' }, formatYen(it.unitPrice)),
        h('td', { class: 'num' }, it.taxRate === 0 ? '非課税' : `${it.taxRate}%`),
        h('td', { class: 'num' }, formatYen(t.lineAmounts[i])),
      ),
    )
  })
  p.append(
    h(
      'table',
      { class: 'pv-items' },
      h('thead', {}, h('tr', {}, ...['品名', '数量', '単価', '税率', '金額(税抜)'].map((x) => h('th', {}, x)))),
      tbody,
    ),
  )
  if (current.items.some((i) => i.taxRate === 8)) p.append(h('p', { class: 'small' }, '※ は軽減税率（8%）対象'))

  const sum = h('table', { class: 'pv-sum' })
  for (const r of t.byRate) {
    if (r.subtotal === 0) continue
    sum.append(
      h('tr', {}, h('th', {}, r.rate === 0 ? '非課税 対象額' : `${r.rate}%対象 (税抜)`), h('td', { class: 'num' }, formatYen(r.subtotal))),
    )
    if (r.rate !== 0) sum.append(h('tr', {}, h('th', {}, `${r.rate}% 消費税`), h('td', { class: 'num' }, formatYen(r.tax))))
  }
  sum.append(h('tr', { class: 'grand' }, h('th', {}, '合計（税込）'), h('td', { class: 'num' }, formatYen(t.total))))
  if (current.withholding) {
    sum.append(h('tr', {}, h('th', {}, '源泉徴収税額'), h('td', { class: 'num' }, `-${formatYen(t.withholdingTax)}`)))
    sum.append(h('tr', { class: 'grand' }, h('th', {}, '差引請求額'), h('td', { class: 'num' }, formatYen(t.payable))))
  }
  p.append(sum)
  if (iss.bank) p.append(h('div', { class: 'pv-bank' }, h('strong', {}, '振込先'), h('div', { class: 'pre' }, iss.bank)))
  if (current.notes) p.append(h('div', { class: 'pv-notes' }, h('strong', {}, '備考'), h('div', { class: 'pre' }, current.notes)))
}

function onChange() {
  persist()
  renderPreview()
  renderWarnings()
}

let warnEl: HTMLElement
function renderWarnings() {
  const w: string[] = []
  if (!isValidRegistrationNumber(data.issuer.registrationNumber)) w.push('登録番号は「T」+数字13桁で入力してください（例: T1234567890123）。')
  if (!data.issuer.registrationNumber) w.push('登録番号が未入力です。適格請求書として発行する場合は登録番号が必要です。')
  if (!current.clientName) w.push('請求先名が未入力です。')
  if (current.items.length === 0) w.push('明細がありません。「＋ 明細を追加」から入力してください。')
  warnEl.replaceChildren(...w.map((m) => h('li', {}, m)))
}

function itemRow(item: LineItem, idx: number, rebuild: () => void): HTMLElement {
  const name = textInput(item.name, (v) => ((item.name = v), onChange()), { 'aria-label': `品名 ${idx + 1}`, placeholder: '品名' })
  const qty = textInput(String(item.qty), () => {}, { 'aria-label': `数量 ${idx + 1}`, inputmode: 'decimal' })
  const unit = textInput(item.unit, (v) => ((item.unit = v), onChange()), { 'aria-label': `単位 ${idx + 1}`, size: 3 })
  const price = textInput(String(item.unitPrice), () => {}, { 'aria-label': `単価 ${idx + 1}`, inputmode: 'decimal' })
  const bindNum = (el: HTMLInputElement, key: 'qty' | 'unitPrice') => {
    el.addEventListener('input', () => {
      const n = parseNumber(el.value)
      el.classList.toggle('invalid', n === null && el.value.trim() !== '')
      item[key] = n ?? 0
      onChange()
    })
    el.addEventListener('blur', () => {
      const n = parseNumber(el.value)
      if (n !== null) el.value = String(n)
    })
  }
  bindNum(qty, 'qty')
  bindNum(price, 'unitPrice')
  const rate = h('select', { 'aria-label': `税率 ${idx + 1}` })
  for (const r of RATES) rate.append(h('option', { value: String(r) }, r === 0 ? '非課税' : `${r}%`))
  rate.value = String(item.taxRate)
  rate.addEventListener('change', () => {
    item.taxRate = Number(rate.value) as TaxRate
    onChange()
  })
  const del = h('button', { type: 'button', class: 'danger', 'aria-label': `明細 ${idx + 1} を削除` }, '削除')
  del.addEventListener('click', () => {
    current.items.splice(idx, 1)
    persist()
    rebuild()
  })
  return h('div', { class: 'item-row' }, name, qty, unit, price, rate, del)
}

function buildForm(): HTMLElement {
  const form = h('div', { class: 'form' })
  const iss = data.issuer

  const issuerSec = h('section', { class: 'card' }, h('h2', {}, '発行者情報（自分の情報）'))
  issuerSec.append(
    field('氏名・屋号', textInput(iss.name, (v) => ((iss.name = v), onChange()), { id: 'issuer-name' })),
    field('登録番号（インボイス）', textInput(iss.registrationNumber, (v) => ((iss.registrationNumber = v), onChange()), { id: 'issuer-reg', placeholder: 'T1234567890123' }), 'Tと13桁の数字'),
    field('住所', (() => { const t = h('textarea', { rows: 2, id: 'issuer-address' }); t.value = iss.address; t.addEventListener('input', () => { iss.address = t.value; onChange() }); return t })()),
    field('電話番号', textInput(iss.tel, (v) => ((iss.tel = v), onChange()))),
    field('振込先', (() => { const t = h('textarea', { rows: 2, id: 'issuer-bank' }); t.value = iss.bank; t.addEventListener('input', () => { iss.bank = t.value; onChange() }); return t })()),
  )

  const metaSec = h('section', { class: 'card' }, h('h2', {}, '請求書情報'))
  const date = (v: string, set: (s: string) => void, id: string) => {
    const el = h('input', { type: 'date', id })
    el.value = v
    el.addEventListener('input', () => { set(el.value); onChange() })
    return el
  }
  metaSec.append(
    field('書類名', textInput(current.title, (v) => ((current.title = v), onChange()))),
    field('請求先（御中の前の名称）', textInput(current.clientName, (v) => ((current.clientName = v), onChange()), { id: 'client-name' })),
    field('請求書番号', textInput(current.number, (v) => ((current.number = v), onChange()), { id: 'inv-number' })),
    field('発行日', date(current.issueDate, (s) => (current.issueDate = s), 'issue-date')),
    field('お支払期限', date(current.dueDate, (s) => (current.dueDate = s), 'due-date')),
  )

  const itemsSec = h('section', { class: 'card' }, h('h2', {}, '明細'))
  const list = h('div', { class: 'items', id: 'items' })
  const rebuildItems = () => {
    list.replaceChildren(...current.items.map((it, i) => itemRow(it, i, rebuildItems)))
    renderPreview()
    renderWarnings()
  }
  const add = h('button', { type: 'button', id: 'add-item' }, '＋ 明細を追加')
  add.addEventListener('click', () => {
    current.items.push({ name: '', qty: 1, unit: '式', unitPrice: 0, taxRate: 10 })
    persist()
    rebuildItems()
  })
  itemsSec.append(
    h('div', { class: 'item-head' }, ...['品名', '数量', '単位', '単価(円)', '税率', ''].map((x) => h('span', {}, x))),
    list,
    add,
  )

  const optSec = h('section', { class: 'card' }, h('h2', {}, '計算オプション'))
  const rounding = h('select', { id: 'rounding' })
  ;([['floor', '切り捨て'], ['round', '四捨五入'], ['ceil', '切り上げ']] as [RoundingMode, string][]).forEach(([v, l]) => rounding.append(h('option', { value: v }, l)))
  rounding.value = current.rounding
  rounding.addEventListener('change', () => { current.rounding = rounding.value as RoundingMode; onChange() })
  const wh = h('input', { type: 'checkbox', id: 'withholding' })
  wh.checked = current.withholding
  wh.addEventListener('change', () => { current.withholding = wh.checked; onChange() })
  const notes = h('textarea', { rows: 3, id: 'notes' })
  notes.value = current.notes
  notes.addEventListener('input', () => { current.notes = notes.value; onChange() })
  optSec.append(
    field('消費税の端数処理（税率ごとに1回）', rounding),
    h('label', { class: 'check' }, wh, '源泉徴収を差し引く（報酬・料金等 10.21%）'),
    field('備考', notes),
  )

  warnEl = h('ul', { class: 'warn', id: 'warnings' })
  form.append(issuerSec, metaSec, itemsSec, optSec, h('section', { class: 'card' }, h('h2', {}, '入力チェック'), warnEl))
  rebuildItems()
  return form
}

function refreshSelect() {
  selectEl.replaceChildren(
    ...data.invoices.map((inv) => {
      const o = h('option', { value: inv.id }, `${inv.number || '(番号なし)'} ${inv.clientName || ''}`.trim())
      return o
    }),
  )
  selectEl.value = current.id
}

let formHost: HTMLElement
function switchTo(inv: Invoice) {
  current = inv
  formHost.replaceChildren(buildForm())
  refreshSelect()
}

function build() {
  root.replaceChildren()
  const header = h('header', { class: 'site-header' }, h('h1', {}, '請求書ジェネレーター'), h('p', {}, '登録不要・オフライン対応。入力内容はこのブラウザの外には送信されません。'))

  selectEl = h('select', { id: 'invoice-select', 'aria-label': '保存済みの請求書' })
  selectEl.addEventListener('change', () => {
    const inv = data.invoices.find((x) => x.id === selectEl.value)
    if (inv) switchTo(inv)
  })
  const btn = (id: string, label: string, cls = '') => h('button', { type: 'button', id, class: cls }, label)
  const bNew = btn('btn-new', '新規作成')
  const bDup = btn('btn-dup', '複製')
  const bDel = btn('btn-del', '削除', 'danger')
  const bCsv = btn('btn-csv', '明細CSV')
  const bJson = btn('btn-json', 'バックアップ(JSON)')
  const bPrint = btn('btn-print', '印刷 / PDF保存', 'primary')
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', id: 'import-file', hidden: true })
  const bImp = btn('btn-import', '復元(JSON読込)')

  bNew.addEventListener('click', () => {
    const inv = newInvoice(data.invoices.length + 1)
    data.invoices.unshift(inv)
    persist()
    switchTo(inv)
    setStatus('新しい請求書を作成しました。')
  })
  bDup.addEventListener('click', () => {
    const copy: Invoice = JSON.parse(JSON.stringify(current))
    copy.id = `inv-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
    copy.number = `${current.number}-copy`
    data.invoices.unshift(copy)
    persist()
    switchTo(copy)
    setStatus('請求書を複製しました。')
  })
  bDel.addEventListener('click', () => {
    if (!window.confirm('この請求書を削除します。よろしいですか？')) return
    data.invoices = data.invoices.filter((x) => x.id !== current.id)
    if (data.invoices.length === 0) data.invoices.push(newInvoice(1))
    persist()
    switchTo(data.invoices[0])
    setStatus('削除しました。')
  })
  bCsv.addEventListener('click', () => {
    download(buildItemsCsvBlob(current, calcTotals(current)), safeFileName('invoice-items', 'csv'))
    setStatus('CSVをダウンロードしました（Excelで開けるUTF-8形式）。')
  })
  bJson.addEventListener('click', () => {
    download(exportJson(data), safeFileName('invoice-backup', 'json'))
    setStatus('バックアップをダウンロードしました。')
  })
  bPrint.addEventListener('click', () => window.print())
  bImp.addEventListener('click', () => fileIn.click())
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0]
    if (!f) return
    try {
      if (f.size > 5_000_000) throw new Error('ファイルが大きすぎます（5MB以下）')
      const imported = parseImport(await f.text())
      const ids = new Set(data.invoices.map((x) => x.id))
      const added = imported.invoices.filter((x) => !ids.has(x.id))
      data.invoices = [...added, ...data.invoices]
      if (imported.issuer.name || imported.issuer.registrationNumber) data.issuer = imported.issuer
      persist()
      switchTo(data.invoices[0])
      setStatus(`${added.length}件の請求書を読み込みました。`)
    } catch (e) {
      setStatus(`読み込みに失敗しました: ${(e as Error).message}`, true)
    } finally {
      fileIn.value = ''
    }
  })

  const toolbar = h('div', { class: 'toolbar no-print' }, selectEl, bNew, bDup, bDel, bCsv, bJson, bImp, fileIn, bPrint)
  formHost = h('div', { class: 'form-host no-print' })
  previewEl = h('article', { class: 'preview', id: 'preview', 'aria-label': '請求書プレビュー' })
  const disclaimer = h(
    'footer',
    { class: 'disclaimer no-print' },
    h('p', {}, '本ツールは請求書作成の補助であり、税務・法律上の助言ではありません。適格請求書の記載要件や税率・端数処理は、国税庁の公表資料または税理士にご確認ください。'),
    h('p', {}, 'データはお使いのブラウザ（localStorage）にのみ保存されます。ブラウザのデータ削除で消えるため、定期的にバックアップ(JSON)を取得してください。'),
  )
  root.append(header, toolbar, statusEl, h('main', { class: 'layout' }, formHost, previewEl), disclaimer)
  switchTo(current)
}

build()

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
