import './style.css'
import { computeTotals, validateItems, type LineItem, type Rounding, type TaxRate } from './calc'
import { buildInvoiceListCsv, csvBlob, datedFileName, stripBom } from './csv'
import { loadData, parseBackup, saveData, type AppData, type Invoice } from './model'
import { isValidRegistrationNumber, normalizeRegistrationNumber, parseNumber, safeFileToken } from './normalize'

const yen = (n: number) => '¥' + n.toLocaleString('ja-JP')
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

let data: AppData = loadData()
let currentId = newId()

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main>
  <h1>請求書ジェネレーター</h1>
  <p class="lead">登録不要・オフライン対応。入力したデータはこのブラウザの中だけに保存され、外部へ送信されません。</p>

  <section class="card" aria-labelledby="h-issuer">
    <h2 id="h-issuer">発行者情報</h2>
    <div class="grid">
      <label>氏名または名称<input id="issuer-name" autocomplete="off" /></label>
      <label>登録番号（T＋13桁）<input id="issuer-reg" placeholder="T1234567890123" autocomplete="off" /></label>
      <label>住所<input id="issuer-address" autocomplete="off" /></label>
      <label>振込先<input id="issuer-bank" autocomplete="off" /></label>
    </div>
    <p class="hint">登録番号は国税庁の適格請求書発行事業者公表サイトで確認できます。未登録の場合は空欄にしてください。</p>
  </section>

  <section class="card" aria-labelledby="h-form">
    <h2 id="h-form">請求内容</h2>
    <div class="grid">
      <label>請求書番号<input id="inv-number" autocomplete="off" /></label>
      <label>発行日<input id="inv-issue" type="date" /></label>
      <label>支払期限<input id="inv-due" type="date" /></label>
      <label>宛名（請求先）<input id="inv-client" autocomplete="off" /></label>
      <label>端数処理
        <select id="inv-rounding"><option value="floor">切り捨て</option><option value="round">四捨五入</option><option value="ceil">切り上げ</option></select>
      </label>
      <label>源泉徴収
        <select id="inv-withholding"><option value="no">なし</option><option value="yes">あり（報酬・料金等）</option></select>
      </label>
    </div>
    <div class="items">
      <table>
        <thead><tr><th>品名・内容</th><th class="num">数量</th><th class="num">単価(円)</th><th>税率</th><th class="num">金額(円)</th><th></th></tr></thead>
        <tbody id="items-body"></tbody>
      </table>
    </div>
    <label>備考<textarea id="inv-note" rows="2"></textarea></label>
    <div class="actions">
      <button type="button" id="add-item" class="secondary">明細を追加</button>
      <button type="button" id="save-invoice">この請求書を保存</button>
      <button type="button" id="new-invoice" class="secondary">新規作成</button>
      <button type="button" id="print">PDFとして保存・印刷</button>
    </div>
    <ul id="errors" role="alert"></ul>
    <ul id="warnings"></ul>
    <p id="status" role="status"></p>
  </section>

  <section class="card" id="preview-card" aria-labelledby="h-preview">
    <h2 id="h-preview">プレビュー</h2>
    <div id="preview"></div>
  </section>

  <section class="card" aria-labelledby="h-saved">
    <h2 id="h-saved">保存済みの請求書</h2>
    <div class="items"><table>
      <thead><tr><th>番号</th><th>発行日</th><th>宛名</th><th class="num">請求額</th><th></th></tr></thead>
      <tbody id="saved-body"></tbody>
    </table></div>
    <div class="actions">
      <button type="button" id="export-csv" class="secondary">一覧をCSVでダウンロード</button>
      <button type="button" id="export-json" class="secondary">バックアップ(JSON)を書き出す</button>
      <label class="filebtn">バックアップを読み込む<input id="import-json" type="file" accept="application/json,.json" /></label>
    </div>
    <p class="hint">ブラウザのデータ削除や端末の変更で保存内容が消えることがあります。定期的にバックアップを書き出してください。</p>
  </section>

  <footer>
    <p>本ツールは請求書作成の補助を目的とした一般的な計算・書式の提供であり、税務・法律上の助言ではありません。インボイス制度の要件や源泉徴収の要否は、国税庁の公表情報や税理士等の専門家にご確認ください。</p>
    <p>プライバシー: 入力内容は端末のブラウザ（localStorage）にのみ保存されます。アクセス解析・外部通信は行いません。</p>
  </footer>
</main>`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const itemsBody = $('items-body')

function addItemRow(it: LineItem = { description: '', quantity: 1, unitPriceYen: 0, taxRate: 10 }) {
  const tr = document.createElement('tr')
  const mk = (cls: string, val: string, inputMode?: string) => {
    const td = document.createElement('td')
    const inp = document.createElement('input')
    inp.className = cls
    inp.value = val
    if (inputMode) inp.inputMode = inputMode
    inp.autocomplete = 'off'
    inp.addEventListener('input', render)
    td.appendChild(inp)
    tr.appendChild(td)
    return inp
  }
  const d = mk('it-desc', it.description)
  d.setAttribute('aria-label', '品名・内容')
  mk('it-qty', String(it.quantity), 'decimal').setAttribute('aria-label', '数量')
  mk('it-price', String(it.unitPriceYen), 'decimal').setAttribute('aria-label', '単価')
  const tdRate = document.createElement('td')
  const sel = document.createElement('select')
  sel.className = 'it-rate'
  sel.setAttribute('aria-label', '税率')
  for (const [v, l] of [['10', '10%'], ['8', '8%（軽減）']]) {
    const o = document.createElement('option')
    o.value = v
    o.textContent = l
    sel.appendChild(o)
  }
  sel.value = String(it.taxRate)
  sel.addEventListener('change', render)
  tdRate.appendChild(sel)
  tr.appendChild(tdRate)
  const tdAmt = document.createElement('td')
  tdAmt.className = 'num it-amount'
  tr.appendChild(tdAmt)
  const tdDel = document.createElement('td')
  const del = document.createElement('button')
  del.type = 'button'
  del.className = 'danger it-del'
  del.textContent = '削除'
  del.addEventListener('click', () => {
    tr.remove()
    render()
  })
  tdDel.appendChild(del)
  tr.appendChild(tdDel)
  itemsBody.appendChild(tr)
}

function readItems(): LineItem[] {
  return Array.from(itemsBody.querySelectorAll('tr')).map((tr) => ({
    description: tr.querySelector<HTMLInputElement>('.it-desc')!.value,
    quantity: parseNumber(tr.querySelector<HTMLInputElement>('.it-qty')!.value),
    unitPriceYen: parseNumber(tr.querySelector<HTMLInputElement>('.it-price')!.value),
    taxRate: (tr.querySelector<HTMLSelectElement>('.it-rate')!.value === '8' ? 8 : 10) as TaxRate,
  }))
}

function readInvoice(): Invoice {
  return {
    id: currentId,
    number: $<HTMLInputElement>('inv-number').value.trim(),
    issueDate: $<HTMLInputElement>('inv-issue').value,
    dueDate: $<HTMLInputElement>('inv-due').value,
    clientName: $<HTMLInputElement>('inv-client').value.trim(),
    items: readItems(),
    rounding: $<HTMLSelectElement>('inv-rounding').value as Rounding,
    withholding: $<HTMLSelectElement>('inv-withholding').value === 'yes',
    note: $<HTMLTextAreaElement>('inv-note').value,
  }
}

function fillForm(inv: Invoice) {
  currentId = inv.id
  $<HTMLInputElement>('inv-number').value = inv.number
  $<HTMLInputElement>('inv-issue').value = inv.issueDate
  $<HTMLInputElement>('inv-due').value = inv.dueDate
  $<HTMLInputElement>('inv-client').value = inv.clientName
  $<HTMLSelectElement>('inv-rounding').value = inv.rounding
  $<HTMLSelectElement>('inv-withholding').value = inv.withholding ? 'yes' : 'no'
  $<HTMLTextAreaElement>('inv-note').value = inv.note
  itemsBody.textContent = ''
  const items = inv.items.length > 0 ? inv.items : [undefined]
  items.forEach((it) => addItemRow(it))
  render()
}

function newInvoice() {
  currentId = newId()
  const next = String(data.invoices.length + 1).padStart(3, '0')
  fillForm({
    id: currentId, number: `INV-${next}`, issueDate: today(), dueDate: '', clientName: '',
    items: [], rounding: 'floor', withholding: false, note: '',
  })
}

function readIssuer() {
  return {
    name: $<HTMLInputElement>('issuer-name').value.trim(),
    address: $<HTMLInputElement>('issuer-address').value.trim(),
    registrationNumber: normalizeRegistrationNumber($<HTMLInputElement>('issuer-reg').value),
    bank: $<HTMLInputElement>('issuer-bank').value.trim(),
  }
}

function p(parent: HTMLElement, text: string, tag = 'p') {
  const e = document.createElement(tag)
  e.textContent = text
  parent.appendChild(e)
  return e
}

function cell(tr: HTMLElement, text: string, cls = '', tag = 'td') {
  const c = document.createElement(tag)
  c.textContent = text
  if (cls) c.className = cls
  tr.appendChild(c)
}

function render() {
  const inv = readInvoice()
  const issuer = readIssuer()
  const errors = validateItems(inv.items)
  const errBox = $('errors')
  errBox.textContent = ''
  errors.forEach((e) => p(errBox, e, 'li'))
  const warnBox = $('warnings')
  warnBox.textContent = ''
  if (issuer.registrationNumber === '') {
    p(warnBox, '登録番号が未入力です。このままでは適格請求書の記載事項を満たしません（免税事業者・未登録の場合は問題ありません）。', 'li')
  } else if (!isValidRegistrationNumber(issuer.registrationNumber)) {
    p(warnBox, '登録番号は「T」＋数字13桁で入力してください。', 'li')
  }
  if (inv.clientName === '') p(warnBox, '宛名が未入力です。適格請求書には交付を受ける事業者の名称の記載が必要です（不特定多数への小売等を除く）。', 'li')

  const safe: LineItem[] = inv.items.map((it) => ({
    ...it,
    quantity: Number.isFinite(it.quantity) && it.quantity >= 0 ? it.quantity : 0,
    unitPriceYen: Number.isFinite(it.unitPriceYen) && it.unitPriceYen >= 0 ? it.unitPriceYen : 0,
  }))
  const t = computeTotals(safe, inv.rounding, inv.withholding)
  Array.from(itemsBody.querySelectorAll('tr')).forEach((tr, i) => {
    tr.querySelector('.it-amount')!.textContent = yen(t.lineAmounts[i] ?? 0)
  })

  const pv = $('preview')
  pv.textContent = ''
  p(pv, '請求書', 'h2')
  const meta = document.createElement('div')
  meta.className = 'meta'
  const left = document.createElement('div')
  p(left, `${inv.clientName || '（宛名未入力）'} 御中`).className = 'client'
  p(left, `請求書番号: ${inv.number}`)
  p(left, `発行日: ${inv.issueDate}`)
  if (inv.dueDate) p(left, `支払期限: ${inv.dueDate}`)
  const right = document.createElement('div')
  p(right, issuer.name)
  if (issuer.address) p(right, issuer.address)
  if (issuer.registrationNumber) p(right, `登録番号: ${issuer.registrationNumber}`)
  meta.append(left, right)
  pv.appendChild(meta)
  p(pv, `ご請求金額: ${yen(t.payableYen)}`, 'p').className = 'total'

  const table = document.createElement('table')
  const thead = document.createElement('tr')
  ;['品名・内容', '数量', '単価', '税率', '金額'].forEach((h, i) => cell(thead, h, i > 0 ? 'num' : '', 'th'))
  table.appendChild(thead)
  inv.items.forEach((it, i) => {
    const tr = document.createElement('tr')
    cell(tr, (it.taxRate === 8 ? '※' : '') + it.description)
    cell(tr, Number.isFinite(it.quantity) ? String(it.quantity) : '-', 'num')
    cell(tr, Number.isFinite(it.unitPriceYen) ? yen(it.unitPriceYen) : '-', 'num')
    cell(tr, `${it.taxRate}%`, 'num')
    cell(tr, yen(t.lineAmounts[i] ?? 0), 'num')
    table.appendChild(tr)
  })
  pv.appendChild(table)
  if (inv.items.some((it) => it.taxRate === 8)) p(pv, '※は軽減税率（8%）対象')

  const sum = document.createElement('table')
  t.groups.forEach((g) => {
    const tr = document.createElement('tr')
    cell(tr, `${g.rate}%対象 小計（税抜）`)
    cell(tr, yen(g.subtotalYen), 'num')
    cell(tr, `消費税 ${yen(g.taxYen)}`, 'num')
    sum.appendChild(tr)
  })
  const rowT = (label: string, v: number) => {
    const tr = document.createElement('tr')
    cell(tr, label)
    cell(tr, yen(v), 'num')
    cell(tr, '')
    sum.appendChild(tr)
  }
  rowT('合計（税込）', t.totalYen)
  if (inv.withholding) {
    rowT('源泉徴収税額（目安）', -t.withholdingYen)
    rowT('差引ご請求額', t.payableYen)
  }
  pv.appendChild(sum)
  if (issuer.bank) p(pv, `お振込先: ${issuer.bank}`)
  if (inv.note) p(pv, `備考: ${inv.note}`)
}

function setStatus(msg: string) {
  $('status').textContent = msg
}

function persist() {
  data.issuer = readIssuer()
  if (!saveData(data)) setStatus('保存に失敗しました（ブラウザの保存領域が使えません）。バックアップの書き出しをご利用ください。')
}

function renderSaved() {
  const body = $('saved-body')
  body.textContent = ''
  data.invoices.forEach((inv) => {
    const t = computeTotals(inv.items, inv.rounding, inv.withholding)
    const tr = document.createElement('tr')
    cell(tr, inv.number)
    cell(tr, inv.issueDate)
    cell(tr, inv.clientName)
    cell(tr, yen(t.payableYen), 'num')
    const td = document.createElement('td')
    const open = document.createElement('button')
    open.type = 'button'
    open.className = 'secondary saved-open'
    open.textContent = '開く'
    open.addEventListener('click', () => {
      fillForm(structuredClone(inv))
      setStatus(`「${inv.number}」を読み込みました。`)
    })
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'danger saved-del'
    del.textContent = '削除'
    del.addEventListener('click', () => {
      if (!confirm(`「${inv.number}」を削除しますか？`)) return
      data.invoices = data.invoices.filter((x) => x.id !== inv.id)
      persist()
      renderSaved()
    })
    td.append(open, ' ', del)
    tr.appendChild(td)
    body.appendChild(tr)
  })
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

$('add-item').addEventListener('click', () => {
  addItemRow()
  render()
})
$('new-invoice').addEventListener('click', newInvoice)
$('save-invoice').addEventListener('click', () => {
  const inv = readInvoice()
  const errs = validateItems(inv.items)
  if (errs.length > 0) {
    setStatus('入力エラーがあるため保存できません。')
    return
  }
  const idx = data.invoices.findIndex((x) => x.id === inv.id)
  if (idx >= 0) data.invoices[idx] = inv
  else data.invoices.push(inv)
  persist()
  renderSaved()
  setStatus(`「${inv.number}」を保存しました。`)
})
$('print').addEventListener('click', () => {
  const inv = readInvoice()
  if (validateItems(inv.items).length > 0) {
    setStatus('入力エラーがあるため印刷できません。')
    return
  }
  // 印刷ダイアログの既定ファイル名に使われる（英数字のみ）
  const prev = document.title
  document.title = safeFileToken(inv.number)
  window.print()
  document.title = prev
})
$('export-csv').addEventListener('click', () => {
  download(csvBlob(buildInvoiceListCsv(data.invoices)), datedFileName('invoice-list', 'csv'))
})
$('export-json').addEventListener('click', () => {
  data.issuer = readIssuer()
  download(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }),
    datedFileName('invoice-generator-backup', 'json'),
  )
})
$<HTMLInputElement>('import-json').addEventListener('change', async (ev) => {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = stripBom(await file.text())
    const imported = parseBackup(text)
    if (data.invoices.length > 0 && !confirm('現在の保存内容を読み込んだバックアップで置き換えます。よろしいですか？')) return
    data = imported
    fillIssuer() // persist() はフォームの発行者欄を読むため、先に反映する
    persist()
    renderSaved()
    newInvoice()
    setStatus(`バックアップを読み込みました（請求書${data.invoices.length}件）。`)
  } catch (e) {
    setStatus(e instanceof Error ? e.message : '読み込みに失敗しました。')
  } finally {
    input.value = ''
  }
})

function fillIssuer() {
  $<HTMLInputElement>('issuer-name').value = data.issuer.name
  $<HTMLInputElement>('issuer-address').value = data.issuer.address
  $<HTMLInputElement>('issuer-reg').value = data.issuer.registrationNumber
  $<HTMLInputElement>('issuer-bank').value = data.issuer.bank
}
;['issuer-name', 'issuer-address', 'issuer-reg', 'issuer-bank'].forEach((id) => {
  $(id).addEventListener('input', render)
  $(id).addEventListener('change', persist)
})
;['inv-number', 'inv-issue', 'inv-due', 'inv-client', 'inv-rounding', 'inv-withholding', 'inv-note'].forEach((id) => {
  $(id).addEventListener('input', render)
  $(id).addEventListener('change', render)
})

fillIssuer()
renderSaved()
newInvoice()

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
