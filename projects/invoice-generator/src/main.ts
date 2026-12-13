import './style.css'
import type { Invoice, LineItem, TaxRate } from './types'
import {
  formatYen,
  isValidRegistrationNo,
  lineAmount,
  normalizeRegistrationNo,
  parseNumber,
  totalsOf,
  validateInvoice,
} from './calc'
import { buildInvoiceCsvBlob, safeFileName } from './csv'
import {
  buildExportBlob,
  loadData,
  newInvoice,
  parseImport,
  saveData,
  type AppData,
} from './storage'

const data: AppData = loadData()
const today = (() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})()
const nextNumber = () => `${today.slice(0, 7).replace('-', '')}-${String(data.invoices.length + 1).padStart(3, '0')}`
let current: Invoice = data.draft ?? newInvoice(data.issuer, today, nextNumber())

const app = document.getElementById('app')!
app.innerHTML = `
<header class="site">
  <h1>インボイス対応 請求書ジェネレーター</h1>
  <p>登録不要・オフライン対応。入力内容はこのブラウザの外に送信されません。</p>
</header>
<main>
  <div class="form-col">
    <section class="card">
      <h2>発行者情報（次回以降も自動で使います）</h2>
      <label>発行者名（屋号・氏名・法人名）<input id="issuerName" autocomplete="off"></label>
      <label>住所<input id="issuerAddress" autocomplete="off"></label>
      <label>適格請求書発行事業者の登録番号（T+13桁）<input id="issuerReg" placeholder="T1234567890123" autocomplete="off"></label>
      <label>連絡先<input id="issuerContact" autocomplete="off"></label>
      <label>振込先<textarea id="issuerBank" rows="2"></textarea></label>
    </section>
    <section class="card">
      <h2>請求書の内容</h2>
      <label>請求書番号<input id="number" autocomplete="off"></label>
      <label>発行日<input id="issueDate" type="date"></label>
      <label>支払期限<input id="dueDate" type="date"></label>
      <label>請求先名<input id="clientName" autocomplete="off"></label>
      <label>件名<input id="subject" autocomplete="off"></label>
      <label>金額の入力方法
        <select id="priceMode"><option value="exclusive">税抜価格で入力</option><option value="inclusive">税込価格で入力</option></select>
      </label>
      <label>消費税の端数処理（税率ごとに1回）
        <select id="rounding"><option value="floor">切り捨て</option><option value="round">四捨五入</option><option value="ceil">切り上げ</option></select>
      </label>
      <label><input id="withholding" type="checkbox"> 源泉徴収税額を差し引く（報酬・料金等の場合）</label>
      <div id="items"></div>
      <div class="row"><button type="button" id="addItem" class="secondary">明細を追加</button></div>
      <label>備考<textarea id="notes" rows="2"></textarea></label>
      <p id="errors" class="errors" role="alert"></p>
      <p id="warnings" class="notice"></p>
    </section>
    <section class="card">
      <h2>操作</h2>
      <div class="row">
        <button type="button" id="save">この請求書を保存</button>
        <button type="button" id="print">印刷 / PDF保存</button>
        <button type="button" id="csv" class="secondary">CSVダウンロード</button>
      </div>
      <div class="row">
        <button type="button" id="newInv" class="secondary">新しい請求書</button>
        <button type="button" id="exportJson" class="secondary">バックアップ(JSON)</button>
        <label class="secondary" style="margin:0"><span class="notice">復元:</span> <input id="importJson" type="file" accept=".json,application/json"></label>
      </div>
      <p id="status" class="notice" role="status"></p>
      <h2>保存済みの請求書</h2>
      <ul id="saved" class="saved"></ul>
    </section>
  </div>
  <section id="preview" aria-label="請求書プレビュー"></section>
</main>`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

function el(tag: string, text = '', cls = ''): HTMLElement {
  const e = document.createElement(tag)
  if (text) e.textContent = text
  if (cls) e.className = cls
  return e
}

function jpDate(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : ''
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function setStatus(msg: string) {
  $('status').textContent = msg
}

function persist() {
  data.draft = current
  data.issuer = current.issuer
  saveData(data)
}

/* ---------- フォーム <-> 状態 ---------- */
function writeForm() {
  $<HTMLInputElement>('issuerName').value = current.issuer.name
  $<HTMLInputElement>('issuerAddress').value = current.issuer.address
  $<HTMLInputElement>('issuerReg').value = current.issuer.registrationNo
  $<HTMLInputElement>('issuerContact').value = current.issuer.contact
  $<HTMLTextAreaElement>('issuerBank').value = current.issuer.bank
  $<HTMLInputElement>('number').value = current.number
  $<HTMLInputElement>('issueDate').value = current.issueDate
  $<HTMLInputElement>('dueDate').value = current.dueDate
  $<HTMLInputElement>('clientName').value = current.clientName
  $<HTMLInputElement>('subject').value = current.subject
  $<HTMLSelectElement>('priceMode').value = current.priceMode
  $<HTMLSelectElement>('rounding').value = current.rounding
  $<HTMLInputElement>('withholding').checked = current.withholding
  $<HTMLTextAreaElement>('notes').value = current.notes
  renderItemRows()
}

function renderItemRows() {
  const box = $('items')
  box.textContent = ''
  current.items.forEach((it, i) => {
    const row = el('div', '', 'item')
    row.dataset.index = String(i)
    row.innerHTML = `
      <label class="desc">品名<input class="i-desc" autocomplete="off"></label>
      <label>数量<input class="i-qty" inputmode="decimal" autocomplete="off"></label>
      <label>単価(円)<input class="i-price" inputmode="decimal" autocomplete="off"></label>
      <label>税率<select class="i-rate"><option value="10">10%</option><option value="8">8%（軽減）</option><option value="0">0%・非課税</option></select></label>
      <button type="button" class="danger i-del">削除</button>`
    ;(row.querySelector('.i-desc') as HTMLInputElement).value = it.description
    ;(row.querySelector('.i-qty') as HTMLInputElement).value = String(it.quantity)
    ;(row.querySelector('.i-price') as HTMLInputElement).value = String(it.unitPrice)
    ;(row.querySelector('.i-rate') as HTMLSelectElement).value = String(it.taxRate)
    box.appendChild(row)
  })
}

function readForm() {
  const v = (id: string) => $<HTMLInputElement>(id).value
  current.issuer = {
    name: v('issuerName'),
    address: v('issuerAddress'),
    registrationNo: v('issuerReg'),
    contact: v('issuerContact'),
    bank: v('issuerBank'),
  }
  current.number = v('number')
  current.issueDate = v('issueDate')
  current.dueDate = v('dueDate')
  current.clientName = v('clientName')
  current.subject = v('subject')
  current.priceMode = v('priceMode') as Invoice['priceMode']
  current.rounding = v('rounding') as Invoice['rounding']
  current.withholding = $<HTMLInputElement>('withholding').checked
  current.notes = v('notes')
  const items: LineItem[] = []
  document.querySelectorAll<HTMLElement>('#items .item').forEach((row) => {
    const q = parseNumber((row.querySelector('.i-qty') as HTMLInputElement).value)
    const p = parseNumber((row.querySelector('.i-price') as HTMLInputElement).value)
    items.push({
      description: (row.querySelector('.i-desc') as HTMLInputElement).value,
      quantity: q ?? 0,
      unitPrice: p ?? 0,
      taxRate: Number((row.querySelector('.i-rate') as HTMLSelectElement).value) as TaxRate,
    })
  })
  current.items = items
}

/* ---------- プレビュー ---------- */
function renderPreview() {
  const inv = current
  const t = totalsOf(inv)
  const sheet = el('div', '', 'sheet')
  sheet.appendChild(el('h2', '請求書'))

  const meta = el('div', '', 'meta')
  const left = el('div')
  left.appendChild(el('div', `${inv.clientName || '（請求先）'} 御中`, 'client'))
  if (inv.subject) left.appendChild(el('p', `件名: ${inv.subject}`))
  const right = el('div')
  right.appendChild(el('div', `請求書番号: ${inv.number}`))
  right.appendChild(el('div', `発行日: ${jpDate(inv.issueDate)}`))
  if (inv.dueDate) right.appendChild(el('div', `お支払期限: ${jpDate(inv.dueDate)}`))
  right.appendChild(el('div', inv.issuer.name, 'issuer-name'))
  if (inv.issuer.registrationNo.trim())
    right.appendChild(el('div', `登録番号: ${normalizeRegistrationNo(inv.issuer.registrationNo)}`, 'reg'))
  if (inv.issuer.address) right.appendChild(el('div', inv.issuer.address, 'pre'))
  if (inv.issuer.contact) right.appendChild(el('div', inv.issuer.contact, 'pre'))
  meta.append(left, right)
  sheet.appendChild(meta)

  sheet.appendChild(el('div', `ご請求金額: ${formatYen(t.payable)}（税込）`, 'big'))

  const wrap = el('div', '', 'tablewrap')
  const table = el('table')
  const head = el('tr')
  ;['品名', '数量', '単価', '税率', '金額'].forEach((h, i) => head.appendChild(el('th', h, i ? 'num' : '')))
  table.appendChild(head)
  inv.items.forEach((it) => {
    const tr = el('tr')
    tr.appendChild(el('td', it.description + (it.taxRate === 8 ? ' ※' : '')))
    tr.appendChild(el('td', String(it.quantity), 'num'))
    tr.appendChild(el('td', formatYen(it.unitPrice), 'num'))
    tr.appendChild(el('td', `${it.taxRate}%`, 'num'))
    tr.appendChild(el('td', formatYen(lineAmount(it, inv.rounding)), 'num'))
    table.appendChild(tr)
  })
  wrap.appendChild(table)
  sheet.appendChild(wrap)
  if (inv.items.some((i) => i.taxRate === 8)) sheet.appendChild(el('p', '※は軽減税率（8%）対象', 'notice'))

  const sum = el('table')
  t.byRate.forEach((r) => {
    const label = r.rate === 0 ? '0%・非課税対象' : `${r.rate}%対象`
    const a = el('tr')
    a.append(el('td', `${label} 税抜金額`), el('td', formatYen(r.subtotal), 'num'))
    const b = el('tr')
    b.append(el('td', `${label} 消費税額`), el('td', formatYen(r.tax), 'num'))
    sum.append(a, b)
  })
  const tot = el('tr')
  tot.append(el('td', '合計（税込）'), el('td', formatYen(t.total), 'num'))
  sum.appendChild(tot)
  if (inv.withholding) {
    const w = el('tr')
    w.append(el('td', '源泉徴収税額'), el('td', '-' + formatYen(t.withholding), 'num'))
    const p = el('tr')
    p.append(el('td', 'ご請求金額'), el('td', formatYen(t.payable), 'num'))
    sum.append(w, p)
  }
  sheet.appendChild(sum)

  if (inv.issuer.bank) {
    sheet.appendChild(el('p', '振込先', 'notice'))
    sheet.appendChild(el('div', inv.issuer.bank, 'pre'))
  }
  if (inv.notes) {
    sheet.appendChild(el('p', '備考', 'notice'))
    sheet.appendChild(el('div', inv.notes, 'pre'))
  }
  const prev = $('preview')
  prev.textContent = ''
  prev.appendChild(sheet)
}

function renderSaved() {
  const ul = $('saved')
  ul.textContent = ''
  if (data.invoices.length === 0) {
    ul.appendChild(el('li', '保存済みの請求書はありません。'))
    return
  }
  data.invoices.forEach((inv) => {
    const li = el('li')
    const total = totalsOf(inv).payable
    li.appendChild(el('span', `${inv.number} ／ ${inv.clientName || '(請求先未入力)'} ／ ${formatYen(total)}`))
    const box = el('span')
    const open = el('button', '開く', 'secondary')
    open.setAttribute('type', 'button')
    open.dataset.action = 'open'
    open.dataset.id = inv.id
    const del = el('button', '削除', 'danger')
    del.setAttribute('type', 'button')
    del.dataset.action = 'delete'
    del.dataset.id = inv.id
    box.append(open, ' ', del)
    li.appendChild(box)
    ul.appendChild(li)
  })
}

function refresh(showErrors = true) {
  readForm()
  const errs = validateInvoice(current)
  $('errors').textContent = showErrors ? errs.join('\n') : ''
  const warns: string[] = []
  if (!current.issuer.registrationNo.trim()) {
    warns.push('登録番号が未入力です。登録番号がない請求書は適格請求書として扱われません。')
  } else if (isValidRegistrationNo(current.issuer.registrationNo)) {
    warns.push('登録番号の形式は正しい形です（実在確認は国税庁の公表サイトで行ってください）。')
  }
  $('warnings').textContent = warns.join(' ')
  renderPreview()
  persist()
}

/* ---------- イベント ---------- */
document.querySelector('.form-col')!.addEventListener('input', () => refresh())
document.querySelector('.form-col')!.addEventListener('change', () => refresh())

$('addItem').addEventListener('click', () => {
  readForm()
  current.items.push({ description: '', quantity: 1, unitPrice: 0, taxRate: 10 })
  renderItemRows()
  refresh()
})
$('items').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('.i-del')
  if (!btn) return
  readForm()
  const idx = Number((btn.closest('.item') as HTMLElement).dataset.index)
  current.items.splice(idx, 1)
  if (current.items.length === 0) current.items.push({ description: '', quantity: 1, unitPrice: 0, taxRate: 10 })
  renderItemRows()
  refresh()
})

$('save').addEventListener('click', () => {
  refresh()
  const errs = validateInvoice(current)
  if (errs.length) {
    setStatus('入力エラーがあるため保存できません。')
    return
  }
  const copy: Invoice = JSON.parse(JSON.stringify(current))
  const i = data.invoices.findIndex((x) => x.id === copy.id)
  if (i >= 0) data.invoices[i] = copy
  else data.invoices.unshift(copy)
  persist()
  renderSaved()
  setStatus('保存しました（このブラウザ内にのみ保存されます）。')
})

$('print').addEventListener('click', () => {
  refresh()
  if (validateInvoice(current).length) {
    setStatus('入力エラーがあるため印刷できません。')
    return
  }
  window.print()
})

$('csv').addEventListener('click', () => {
  refresh()
  if (validateInvoice(current).length) {
    setStatus('入力エラーがあるため出力できません。')
    return
  }
  download(buildInvoiceCsvBlob(current), safeFileName(current.number, 'csv', current.issueDate))
})

$('exportJson').addEventListener('click', () => {
  refresh(false)
  download(buildExportBlob(data), `invoice-generator-backup-${today}.json`)
})

$<HTMLInputElement>('importJson').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const parsed = parseImport(await file.text())
    for (const inv of parsed.invoices) {
      const i = data.invoices.findIndex((x) => x.id === inv.id)
      if (i >= 0) data.invoices[i] = inv
      else data.invoices.push(inv)
    }
    if (parsed.issuer.name) current.issuer = parsed.issuer
    writeForm()
    refresh(false)
    renderSaved()
    setStatus(`${parsed.invoices.length}件の請求書を読み込みました。`)
  } catch (err) {
    setStatus(err instanceof Error ? err.message : '読み込みに失敗しました。')
  }
  input.value = ''
})

$('newInv').addEventListener('click', () => {
  current = newInvoice(current.issuer, today, nextNumber())
  writeForm()
  refresh(false)
  setStatus('新しい請求書を作成しました。')
})

$('saved').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  const id = b.dataset.id
  if (b.dataset.action === 'open') {
    const inv = data.invoices.find((x) => x.id === id)
    if (inv) {
      current = JSON.parse(JSON.stringify(inv))
      writeForm()
      refresh(false)
    }
  } else if (b.dataset.action === 'delete') {
    if (window.confirm('この請求書を削除しますか？（元に戻せません）')) {
      data.invoices = data.invoices.filter((x) => x.id !== id)
      persist()
      renderSaved()
    }
  }
})

writeForm()
renderSaved()
refresh(false)

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
