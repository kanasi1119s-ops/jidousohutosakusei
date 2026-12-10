import './style.css'
import { computeTotals, formatYen, isValidRegNo, lineAmount, normalizeRegNo, parseNumber, type Item, type Rounding } from './calc'
import { buildItemsCsv, csvFileName, jsonFileName } from './csv'
import { emptyInvoice, type Invoice } from './model'
import { invoiceToJsonBlob, loadDraft, parseInvoiceJson, saveDraft } from './storage'

const TEMPLATE = `
<header>
  <h1>インボイス請求書ジェネレーター</h1>
  <p class="subtitle">適格請求書の記載事項に沿った請求書を作成し、ブラウザの印刷機能でPDF保存できます。</p>
  <p><span class="badge">登録不要</span> <span class="badge">入力データは外部送信されません</span> <span class="badge">オフライン対応</span></p>
</header>
<main>
  <section class="panel no-print" aria-labelledby="h-form">
    <h2 id="h-form">請求内容の入力</h2>
    <div class="grid">
      <label>発行者名（屋号・氏名）<input id="issuerName" autocomplete="off"></label>
      <label>登録番号（T + 13桁）<input id="regNo" autocomplete="off" placeholder="T1234567890123"></label>
      <label class="wide">発行者の住所<input id="issuerAddress" autocomplete="off"></label>
      <label>請求先名<input id="clientName" autocomplete="off"></label>
      <label>請求書番号<input id="invoiceNo" autocomplete="off"></label>
      <label>発行日<input id="issueDate" type="date"></label>
      <label>支払期限<input id="dueDate" type="date"></label>
      <label>消費税の端数処理（税率ごとに1回）
        <select id="rounding"><option value="floor">切り捨て</option><option value="round">四捨五入</option><option value="ceil">切り上げ</option></select>
      </label>
    </div>
    <h3>明細</h3>
    <div id="items"></div>
    <button type="button" id="add-item">明細を追加</button>
    <div class="grid">
      <label class="wide">振込先<textarea id="bank" rows="2"></textarea></label>
      <label class="wide">備考<textarea id="notes" rows="2"></textarea></label>
    </div>
    <div id="errors" class="errors" role="alert"></div>
    <div class="actions">
      <button type="button" id="print" class="primary">PDFとして保存（印刷）</button>
      <button type="button" id="export-csv">明細CSV</button>
      <button type="button" id="export-json">データ保存（JSON）</button>
      <label class="file-btn">データ読込（JSON）<input id="import-json" type="file" accept="application/json,.json" hidden></label>
      <button type="button" id="reset">新規作成</button>
    </div>
  </section>
  <section class="panel invoice" id="preview" aria-labelledby="h-preview">
    <h2 id="h-preview">請求書</h2>
    <div class="meta">
      <div>請求書番号: <span id="p-no"></span></div>
      <div>発行日: <span id="p-issue"></span></div>
      <div>支払期限: <span id="p-due"></span></div>
    </div>
    <div class="parties">
      <div><strong id="p-client"></strong> 御中</div>
      <div class="issuer"><div id="p-issuer"></div><div id="p-reg"></div><div id="p-addr"></div></div>
    </div>
    <p class="grand">ご請求金額（税込）: <strong id="p-total"></strong></p>
    <table>
      <thead><tr><th>品名</th><th>数量</th><th>単価</th><th>税率</th><th>金額（税抜）</th></tr></thead>
      <tbody id="p-items"></tbody>
    </table>
    <table class="sum">
      <thead><tr><th>税率区分</th><th>対象額（税抜）</th><th>消費税額</th></tr></thead>
      <tbody id="p-rates"></tbody>
      <tfoot><tr><th>合計</th><td id="p-sub"></td><td id="p-tax"></td></tr></tfoot>
    </table>
    <div class="pre" id="p-bank"></div>
    <div class="pre" id="p-notes"></div>
  </section>
  <p class="disclaimer no-print">本ツールは請求書作成の補助です。税務・法務上の判断は税理士等の専門家または国税庁の公表資料でご確認ください。軽減税率（8%）は飲食料品・新聞等が対象で、該当するかの判断は利用者の責任となります。</p>
</main>`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

let inv: Invoice = emptyInvoice(new Date().toISOString().slice(0, 10))
const TEXT_IDS = ['issuerName', 'regNo', 'issuerAddress', 'clientName', 'invoiceNo', 'issueDate', 'dueDate', 'bank', 'notes'] as const
// 数量・単価の入力途中の文字列（全角など）を保持する
let rawInputs: { qty: string; unit: string }[] = []

function syncRaw() {
  rawInputs = inv.items.map((i) => ({ qty: String(i.qty), unit: String(i.unitPrice) }))
}

function fillForm() {
  for (const id of TEXT_IDS) ($<HTMLInputElement>(id)).value = inv[id]
  $<HTMLSelectElement>('rounding').value = inv.rounding
  renderItemRows()
}

function field(cls: string, value: string, label: string, onInput: (v: string) => void): HTMLInputElement {
  const el = document.createElement('input')
  el.className = cls
  el.value = value
  el.setAttribute('aria-label', label)
  el.addEventListener('input', () => onInput(el.value))
  return el
}

function renderItemRows() {
  const box = $('items')
  box.replaceChildren()
  inv.items.forEach((item, idx) => {
    const row = document.createElement('div')
    row.className = 'item-row'
    row.appendChild(field('i-name', item.name, '品名', (v) => { item.name = v; update() }))
    row.appendChild(field('i-qty', rawInputs[idx].qty, '数量', (v) => { rawInputs[idx].qty = v; update() }))
    row.appendChild(field('i-unit', rawInputs[idx].unit, '単価（税抜・円）', (v) => { rawInputs[idx].unit = v; update() }))
    const sel = document.createElement('select')
    sel.className = 'i-rate'
    sel.setAttribute('aria-label', '税率')
    sel.innerHTML = '<option value="10">10%</option><option value="8">8%（軽減）</option>'
    sel.value = String(item.rate)
    sel.addEventListener('change', () => { item.rate = sel.value === '8' ? 8 : 10; update() })
    row.appendChild(sel)
    const del = document.createElement('button')
    del.type = 'button'
    del.textContent = '削除'
    del.className = 'i-del'
    del.addEventListener('click', () => {
      if (inv.items.length === 1) return
      inv.items.splice(idx, 1)
      rawInputs.splice(idx, 1)
      renderItemRows()
      update()
    })
    row.appendChild(del)
    box.appendChild(row)
  })
}

function applyRaw(): string[] {
  const errors: string[] = []
  inv.items.forEach((item, idx) => {
    const q = parseNumber(rawInputs[idx].qty)
    const u = parseNumber(rawInputs[idx].unit)
    if (Number.isNaN(q)) errors.push(`明細${idx + 1}: 数量は数値で入力してください。`)
    else if (q < 0) errors.push(`明細${idx + 1}: 数量は0以上で入力してください。`)
    if (Number.isNaN(u)) errors.push(`明細${idx + 1}: 単価は数値で入力してください。`)
    if (q > 1e9 || Math.abs(u) > 1e10) errors.push(`明細${idx + 1}: 金額が大きすぎます。`)
    item.qty = Number.isNaN(q) ? 0 : q
    item.unitPrice = Number.isNaN(u) ? 0 : u
  })
  return errors
}

function setText(id: string, v: string) { $(id).textContent = v }

function cell(text: string, cls = ''): HTMLTableCellElement {
  const td = document.createElement('td')
  td.textContent = text
  if (cls) td.className = cls
  return td
}

function update() {
  for (const id of TEXT_IDS) inv[id] = ($<HTMLInputElement>(id)).value
  inv.rounding = $<HTMLSelectElement>('rounding').value as Rounding
  const errors = applyRaw()
  if (inv.regNo.trim() !== '' && !isValidRegNo(inv.regNo)) errors.push('登録番号は「T」+13桁の数字で入力してください。')
  if (inv.regNo.trim() === '') errors.push('登録番号が未入力です。適格請求書として発行する場合は登録番号が必要です。')
  $('errors').textContent = errors.join('\n')
  saveDraft(inv)

  const t = computeTotals(inv.items as Item[], inv.rounding)
  setText('p-no', inv.invoiceNo)
  setText('p-issue', inv.issueDate)
  setText('p-due', inv.dueDate)
  setText('p-client', inv.clientName)
  setText('p-issuer', inv.issuerName)
  setText('p-reg', inv.regNo.trim() ? `登録番号: ${normalizeRegNo(inv.regNo)}` : '')
  setText('p-addr', inv.issuerAddress)
  setText('p-total', formatYen(t.total))
  setText('p-bank', inv.bank ? `振込先:\n${inv.bank}` : '')
  setText('p-notes', inv.notes ? `備考:\n${inv.notes}` : '')
  setText('p-sub', formatYen(t.subtotal))
  setText('p-tax', formatYen(t.tax))
  const body = $('p-items')
  body.replaceChildren()
  for (const it of inv.items) {
    const tr = document.createElement('tr')
    tr.append(cell(it.name + (it.rate === 8 ? ' ※' : '')), cell(String(it.qty), 'num'), cell(formatYen(it.unitPrice), 'num'), cell(`${it.rate}%`, 'num'), cell(formatYen(lineAmount(it)), 'num'))
    body.appendChild(tr)
  }
  const rates = $('p-rates')
  rates.replaceChildren()
  for (const r of t.byRate) {
    const tr = document.createElement('tr')
    tr.append(cell(`${r.rate}%対象${r.rate === 8 ? '（※軽減税率）' : ''}`), cell(formatYen(r.subtotal), 'num'), cell(formatYen(r.tax), 'num'))
    rates.appendChild(tr)
  }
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

function init() {
  $('app').innerHTML = TEMPLATE
  const draft = loadDraft()
  if (draft) inv = draft
  syncRaw()
  fillForm()
  for (const id of [...TEXT_IDS, 'rounding'] as const) {
    $(id).addEventListener('input', update)
    $(id).addEventListener('change', update)
  }
  $('add-item').addEventListener('click', () => {
    inv.items.push({ name: '', qty: 1, unitPrice: 0, rate: 10 })
    rawInputs.push({ qty: '1', unit: '0' })
    renderItemRows()
    update()
  })
  $('print').addEventListener('click', () => window.print())
  $('export-csv').addEventListener('click', () => {
    update()
    download(new Blob([buildItemsCsv(inv)], { type: 'text/csv;charset=utf-8' }), csvFileName(inv))
  })
  $('export-json').addEventListener('click', () => {
    update()
    download(invoiceToJsonBlob(inv), jsonFileName(inv))
  })
  $<HTMLInputElement>('import-json').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    try {
      inv = parseInvoiceJson(await file.text())
      syncRaw()
      fillForm()
      update()
    } catch (err) {
      $('errors').textContent = err instanceof Error ? err.message : 'ファイルを読み込めませんでした。'
    }
    input.value = ''
  })
  $('reset').addEventListener('click', () => {
    inv = emptyInvoice(new Date().toISOString().slice(0, 10))
    syncRaw()
    fillForm()
    update()
  })
  update()
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  }
}

init()
