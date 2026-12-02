import './style.css'
import { invoiceCsvBlob, csvFileName } from './csv'
import {
  emptyInvoice,
  emptyItem,
  parseWorkspaceJson,
  type Invoice,
  type Workspace,
} from './model'
import { loadWorkspace, saveWorkspace, workspaceBlob } from './storage'
import {
  calcInvoice,
  formatYen,
  isQtyInRange,
  isUnitPriceInRange,
  isValidRegistrationNumber,
  MAX_ABS_QTY,
  MAX_ABS_UNIT_PRICE,
  MAX_ITEMS,
  normalizeRegistrationNumber,
  parseNumberInput,
  rateLabel,
  type PriceMode,
  type Rounding,
  type TaxRate,
} from './tax'

type Attrs = Record<string, string | boolean | undefined>

function h(tag: string, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue
    if (v === true) el.setAttribute(k, '')
    else el.setAttribute(k, v)
  }
  for (const c of children) el.append(c)
  return el
}

let ws: Workspace = loadWorkspace()
let current: Invoice = ws.invoices[0] ? structuredClone(ws.invoices[0]) : emptyInvoice()
let notice = ''

const app = document.getElementById('app') as HTMLElement

function persist(): void {
  saveWorkspace(ws)
}

function upsertCurrent(): void {
  const i = ws.invoices.findIndex((x) => x.id === current.id)
  const copy = structuredClone(current)
  if (i >= 0) ws.invoices[i] = copy
  else ws.invoices.unshift(copy)
  persist()
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = h('a', { href: url, download: name }) as HTMLAnchorElement
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function field(label: string, id: string, value: string, onInput: (v: string) => void, opts: Attrs = {}): HTMLElement {
  const input = h(opts.multiline ? 'textarea' : 'input', {
    id,
    type: opts.multiline ? undefined : ((opts.type as string) ?? 'text'),
    rows: opts.multiline ? '3' : undefined,
    placeholder: opts.placeholder as string | undefined,
  }) as HTMLInputElement
  input.value = value
  input.addEventListener('input', () => {
    onInput(input.value)
    renderPreview()
    persistDraftIssuer()
  })
  return h('label', { class: 'field', for: id }, h('span', {}, label), input)
}

function persistDraftIssuer(): void {
  persist()
}

function select<T extends string>(label: string, id: string, value: T, options: [T, string][], onChange: (v: T) => void): HTMLElement {
  const sel = h('select', { id }) as HTMLSelectElement
  for (const [v, t] of options) {
    const o = h('option', { value: v }, t) as HTMLOptionElement
    sel.append(o)
  }
  sel.value = value
  sel.addEventListener('change', () => {
    onChange(sel.value as T)
    renderPreview()
  })
  return h('label', { class: 'field', for: id }, h('span', {}, label), sel)
}

function setNotice(msg: string): void {
  notice = msg
  const el = document.getElementById('notice')
  if (el) el.textContent = msg
}

function renderForm(): HTMLElement {
  const form = h('div', { class: 'panel no-print' })
  const iss = ws.issuer

  const issuerBox = h('details', { open: true }, h('summary', {}, '発行者（あなた）の情報'))
  issuerBox.append(
    field('氏名・屋号・会社名', 'issuer-name', iss.name, (v) => (iss.name = v)),
    field('登録番号（T＋数字13桁）', 'issuer-reg', iss.registrationNumber, (v) => {
      iss.registrationNumber = v
      updateRegHint()
    }, { placeholder: 'T1234567890123' }),
    h('p', { id: 'reg-hint', class: 'hint', role: 'status' }),
    field('郵便番号', 'issuer-postal', iss.postalCode, (v) => (iss.postalCode = v)),
    field('住所', 'issuer-address', iss.address, (v) => (iss.address = v)),
    field('電話番号', 'issuer-tel', iss.tel, (v) => (iss.tel = v)),
    field('振込先', 'issuer-bank', iss.bank, (v) => (iss.bank = v), { multiline: true, placeholder: '○○銀行 △△支店 普通 1234567 口座名義' }),
  )

  const invBox = h('details', { open: true }, h('summary', {}, '請求書の情報'))
  invBox.append(
    field('請求書番号', 'inv-number', current.number, (v) => (current.number = v), { placeholder: 'INV-2026-001' }),
    field('発行日', 'inv-issue', current.issueDate, (v) => (current.issueDate = v), { type: 'date' }),
    field('支払期限', 'inv-due', current.dueDate, (v) => (current.dueDate = v), { type: 'date' }),
    field('請求先（宛名）', 'inv-customer', current.customerName, (v) => (current.customerName = v)),
    field('件名', 'inv-subject', current.subject, (v) => (current.subject = v)),
    select<PriceMode>('単価の入力方式', 'inv-mode', current.priceMode, [['exclusive', '税抜価格で入力'], ['inclusive', '税込価格で入力']], (v) => (current.priceMode = v)),
    select<Rounding>('端数処理（税額）', 'inv-rounding', current.rounding, [['floor', '切り捨て'], ['round', '四捨五入'], ['ceil', '切り上げ']], (v) => (current.rounding = v)),
    field('備考', 'inv-notes', current.notes, (v) => (current.notes = v), { multiline: true }),
  )

  const itemsBox = h('details', { open: true }, h('summary', {}, '明細'))
  const list = h('div', { id: 'items' })
  current.items.forEach((it, idx) => {
    const row = h('div', { class: 'item-row', 'data-row': String(idx) })
    const desc = h('input', { type: 'text', 'aria-label': `品名 ${idx + 1}`, class: 'it-desc', placeholder: '品名' }) as HTMLInputElement
    desc.value = it.description
    desc.addEventListener('input', () => { it.description = desc.value; renderPreview() })
    const qty = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': `数量 ${idx + 1}`, class: 'it-qty' }) as HTMLInputElement
    qty.value = String(it.qty)
    qty.addEventListener('change', () => {
      const n = parseNumberInput(qty.value)
      if (isQtyInRange(n)) it.qty = Math.round(n * 1000) / 1000
      else setNotice(`数量は±${MAX_ABS_QTY.toLocaleString('ja-JP')}以内の数値で入力してください（小数第3位まで）。`)
      qty.value = String(it.qty)
      renderPreview()
    })
    const price = h('input', { type: 'text', inputmode: 'numeric', 'aria-label': `単価 ${idx + 1}`, class: 'it-price' }) as HTMLInputElement
    price.value = String(it.unitPrice)
    price.addEventListener('change', () => {
      const n = parseNumberInput(price.value)
      if (isUnitPriceInRange(n)) it.unitPrice = Math.round(n)
      else setNotice(`単価は±${MAX_ABS_UNIT_PRICE.toLocaleString('ja-JP')}円以内の数値で入力してください。`)
      price.value = String(it.unitPrice)
      renderPreview()
    })
    const rate = h('select', { 'aria-label': `税率 ${idx + 1}`, class: 'it-rate' }) as HTMLSelectElement
    for (const r of [10, 8, 0] as TaxRate[]) rate.append(h('option', { value: String(r) }, rateLabel(r)))
    rate.value = String(it.rate)
    rate.addEventListener('change', () => { it.rate = Number(rate.value) as TaxRate; renderPreview() })
    const del = h('button', { type: 'button', class: 'it-del', 'aria-label': `明細 ${idx + 1} を削除` }, '削除')
    del.addEventListener('click', () => {
      current.items.splice(idx, 1)
      if (current.items.length === 0) current.items.push(emptyItem())
      render()
    })
    row.append(desc, qty, price, rate, del)
    list.append(row)
  })
  const add = h('button', { type: 'button', id: 'add-item' }, '＋ 明細を追加')
  add.addEventListener('click', () => {
    if (current.items.length >= MAX_ITEMS) { setNotice(`明細は${MAX_ITEMS}件までです。`); return }
    current.items.push(emptyItem())
    render()
  })
  itemsBox.append(h('div', { class: 'item-head' }, h('span', {}, '品名'), h('span', {}, '数量'), h('span', {}, '単価(円)'), h('span', {}, '税率'), h('span', {})), list, add)

  const actions = h('div', { class: 'actions' })
  const mk = (id: string, text: string, fn: () => void, cls = '') => {
    const b = h('button', { type: 'button', id, class: cls }, text)
    b.addEventListener('click', fn)
    return b
  }
  actions.append(
    mk('save-invoice', 'この請求書を保存', () => { upsertCurrent(); notice = '保存しました（このブラウザ内のみ）。'; render() }, 'primary'),
    mk('print', '印刷／PDFで保存', () => window.print()),
    mk('new-invoice', '新しい請求書', () => { current = emptyInvoice(); notice = ''; render() }),
    mk('export-csv', 'CSVダウンロード', () => download(invoiceCsvBlob(current), csvFileName(current))),
    mk('export-json', 'バックアップ(JSON)', () => { upsertCurrent(); download(workspaceBlob(ws), 'invoice-maker-backup.json') }),
  )
  const importLabel = h('label', { class: 'file-btn' }, 'バックアップを読み込む') as HTMLElement
  const fileInput = h('input', { type: 'file', id: 'import-json', accept: 'application/json,.json' }) as HTMLInputElement
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0]
    if (!f) return
    try {
      const text = await f.text()
      ws = parseWorkspaceJson(text)
      persist()
      current = ws.invoices[0] ? structuredClone(ws.invoices[0]) : emptyInvoice()
      notice = `読み込みました（請求書 ${ws.invoices.length} 件）。`
    } catch (e) {
      notice = (e as Error).message
    }
    render()
  })
  importLabel.append(fileInput)
  actions.append(importLabel)

  const saved = h('details', {}, h('summary', {}, `保存済みの請求書（${ws.invoices.length}件）`))
  const ul = h('ul', { id: 'saved-list' })
  for (const inv of ws.invoices) {
    const li = h('li', {})
    const open = h('button', { type: 'button', class: 'link' }, `${inv.number || '(番号なし)'} ${inv.customerName}`)
    open.addEventListener('click', () => { current = structuredClone(inv); notice = ''; render() })
    const del = h('button', { type: 'button', class: 'link danger', 'aria-label': `${inv.number || '番号なし'} を削除` }, '削除')
    del.addEventListener('click', () => {
      if (!window.confirm('この請求書を削除しますか？（元に戻せません）')) return
      ws.invoices = ws.invoices.filter((x) => x.id !== inv.id)
      persist()
      render()
    })
    li.append(open, ' ', del)
    ul.append(li)
  }
  saved.append(ul)

  form.append(issuerBox, invBox, itemsBox, actions, h('p', { id: 'notice', class: 'hint', role: 'status' }, notice), saved)
  return form
}

function updateRegHint(): void {
  const el = document.getElementById('reg-hint')
  if (!el) return
  const raw = ws.issuer.registrationNumber
  if (raw.trim() === '') el.textContent = '登録番号が空のため、請求書には「適格請求書発行事業者の登録番号」が表示されません。'
  else if (isValidRegistrationNumber(raw)) el.textContent = '形式OK（実在の確認は国税庁の適格請求書発行事業者公表サイトで行ってください）。'
  else el.textContent = '形式が正しくありません。「T」＋数字13桁で入力してください。'
}

function renderPreview(): void {
  const host = document.getElementById('preview')
  if (!host) return
  host.replaceChildren(buildDocument())
  updateRegHint()
}

function buildDocument(): HTMLElement {
  const iss = ws.issuer
  const t = calcInvoice(current.items, current.priceMode, current.rounding)
  const hasReduced = current.items.some((i) => i.rate === 8)
  const doc = h('article', { class: 'doc', id: 'doc' })
  doc.append(h('h2', { class: 'doc-title' }, '請求書'))
  doc.append(
    h('div', { class: 'doc-head' },
      h('div', { class: 'doc-to' },
        h('p', { class: 'doc-customer' }, current.customerName ? `${current.customerName} 御中` : '（請求先を入力）'),
        current.subject ? h('p', {}, `件名: ${current.subject}`) : '',
      ),
      h('div', { class: 'doc-meta' },
        h('p', {}, `請求書番号: ${current.number || '-'}`),
        h('p', {}, `発行日: ${current.issueDate || '-'}`),
        current.dueDate ? h('p', {}, `支払期限: ${current.dueDate}`) : '',
      ),
    ),
  )
  const reg = normalizeRegistrationNumber(iss.registrationNumber)
  doc.append(
    h('div', { class: 'doc-issuer' },
      h('p', { class: 'strong' }, iss.name || '（発行者名を入力）'),
      iss.postalCode || iss.address ? h('p', {}, `${iss.postalCode ? '〒' + iss.postalCode + ' ' : ''}${iss.address}`) : '',
      iss.tel ? h('p', {}, `TEL: ${iss.tel}`) : '',
      reg ? h('p', { id: 'doc-reg' }, `登録番号: ${reg}`) : '',
    ),
  )
  doc.append(h('p', { class: 'doc-total', id: 'doc-total' }, `ご請求金額（税込）: ${formatYen(t.total)}`))

  const tbody = h('tbody', {})
  current.items.forEach((it, i) => {
    tbody.append(
      h('tr', {},
        h('td', {}, (it.rate === 8 ? '※ ' : '') + (it.description || '（品名未入力）')),
        h('td', { class: 'num' }, String(it.qty)),
        h('td', { class: 'num' }, formatYen(it.unitPrice)),
        h('td', { class: 'num' }, `${it.rate}%`),
        h('td', { class: 'num' }, formatYen(t.lineAmounts[i])),
      ),
    )
  })
  doc.append(
    h('table', { class: 'doc-table' },
      h('thead', {}, h('tr', {}, h('th', {}, '品名'), h('th', {}, '数量'), h('th', {}, current.priceMode === 'inclusive' ? '単価(税込)' : '単価(税抜)'), h('th', {}, '税率'), h('th', {}, current.priceMode === 'inclusive' ? '金額(税込)' : '金額(税抜)'))),
      tbody,
    ),
  )
  if (hasReduced) doc.append(h('p', { class: 'small' }, '※ は軽減税率（8%）の対象品目です。'))

  const sum = h('tbody', {})
  for (const r of t.byRate) {
    sum.append(h('tr', { 'data-rate': String(r.rate) },
      h('td', {}, `${r.rate === 0 ? '非課税・不課税' : r.rate + '%対象'} 税抜合計`), h('td', { class: 'num' }, formatYen(r.subtotal)),
      h('td', {}, r.rate === 0 ? '消費税なし' : `消費税(${r.rate}%)`), h('td', { class: 'num' }, formatYen(r.tax)),
    ))
  }
  doc.append(h('table', { class: 'doc-sum' }, sum))
  doc.append(h('p', { class: 'small' }, `税額は税率ごとに合計額に対し1回、${current.rounding === 'floor' ? '切り捨て' : current.rounding === 'round' ? '四捨五入' : '切り上げ'}で計算しています。`))
  if (iss.bank) doc.append(h('p', { class: 'pre' }, `お振込先:\n${iss.bank}`))
  if (current.notes) doc.append(h('p', { class: 'pre' }, `備考:\n${current.notes}`))
  return doc
}

function render(): void {
  const header = h('header', { class: 'site-header no-print' },
    h('h1', {}, 'インボイス対応 請求書メーカー'),
    h('p', { class: 'badges' }, '登録不要・オフライン対応・入力データはこのブラウザの外へ送信されません'),
    h('p', { class: 'disclaimer' }, '本ツールは請求書作成の補助です。記載内容・税額計算の最終確認は利用者の責任で行ってください。税務上の判断は税理士等の専門家にご相談ください。'),
  )
  const main = h('main', { class: 'layout' }, renderForm(), h('section', { id: 'preview', class: 'preview', 'aria-label': 'プレビュー' }))
  app.replaceChildren(header, main)
  renderPreview()
}

render()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // オフライン対応の登録に失敗しても、通常利用は継続できる
    })
  })
}
