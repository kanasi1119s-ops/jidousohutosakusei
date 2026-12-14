import './style.css'
import {
  computeTotals,
  formatYen,
  lineAmount,
  normalizeRegistrationNumber,
  parseNumberLoose,
  validateInvoice,
  type Invoice,
  type Item,
  type TaxRate,
} from './calc'
import { loadInvoice, saveInvoice, invoiceToJsonBlob, parseInvoiceJsonText } from './storage'
import { buildInvoiceCsvBlob, safeFileName } from './csv'

const today = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

app.innerHTML = `
  <h1>請求書ジェネレーター</h1>
  <p class="subtitle">適格請求書（インボイス）の記載事項に沿った請求書を作成し、印刷またはPDF保存できます。</p>
  <div>
    <span class="privacy-badge">登録不要</span>
    <span class="privacy-badge">入力データは外部送信されません</span>
    <span class="privacy-badge">オフラインでも利用可能</span>
  </div>
  <div class="layout">
    <form id="form" class="card" novalidate>
      <h2>発行者（あなた）</h2>
      <div class="field"><label for="issuerName">氏名または名称</label><input id="issuerName" autocomplete="off" /></div>
      <div class="field"><label for="issuerAddress">住所</label><textarea id="issuerAddress"></textarea></div>
      <div class="field"><label for="registrationNumber">登録番号（T＋13桁。未登録なら空欄）</label><input id="registrationNumber" autocomplete="off" /></div>
      <h2>請求内容</h2>
      <div class="field"><label for="clientName">請求先（宛名）</label><input id="clientName" autocomplete="off" /></div>
      <div class="row2">
        <div class="field"><label for="invoiceNumber">請求書番号</label><input id="invoiceNumber" autocomplete="off" /></div>
        <div class="field"><label for="issueDate">発行日</label><input id="issueDate" type="date" /></div>
      </div>
      <div class="row2">
        <div class="field"><label for="transactionDate">取引年月日（期間も可）</label><input id="transactionDate" placeholder="例: 2026年12月分" autocomplete="off" /></div>
        <div class="field"><label for="dueDate">支払期限</label><input id="dueDate" type="date" /></div>
      </div>
      <div class="row2">
        <div class="field"><label for="priceMode">単価の入力方法</label>
          <select id="priceMode"><option value="exclusive">税抜</option><option value="inclusive">税込</option></select></div>
        <div class="field"><label for="rounding">消費税の端数処理</label>
          <select id="rounding"><option value="floor">切り捨て</option><option value="round">四捨五入</option><option value="ceil">切り上げ</option></select></div>
      </div>
      <h2>明細</h2>
      <div class="items-wrap">
        <table class="items-table">
          <thead><tr><th>品名</th><th>数量</th><th>単価(円)</th><th>税率</th><th></th></tr></thead>
          <tbody id="items"></tbody>
        </table>
      </div>
      <div class="actions"><button type="button" class="secondary small" id="add-item">明細を追加</button></div>
      <div class="field"><label for="bankInfo">振込先</label><textarea id="bankInfo"></textarea></div>
      <div class="field"><label for="notes">備考</label><textarea id="notes"></textarea></div>
      <div class="errors" id="errors" role="alert"></div>
      <div class="actions">
        <button type="button" id="print">印刷 / PDFとして保存</button>
        <button type="button" class="secondary" id="export-csv">CSVでダウンロード</button>
        <button type="button" class="secondary" id="export-json">データをエクスポート(JSON)</button>
        <button type="button" class="secondary" id="import-json">データをインポート(JSON)</button>
        <button type="button" class="secondary" id="reset">入力をクリア</button>
        <input type="file" id="import-file" accept="application/json" class="hidden" />
      </div>
      <p class="notice">入力内容はこのブラウザ内（localStorage）にのみ保存されます。ブラウザのデータ消去で失われるため、JSONエクスポートでバックアップしてください。本ツールの出力は税務・法律上の助言ではなく、記載内容の最終確認は発行者自身が行ってください。</p>
    </form>
    <div class="preview-col">
      <h2 class="no-print">プレビュー</h2>
      <div class="invoice" id="preview" aria-label="請求書プレビュー"></div>
    </div>
  </div>
`

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id)
  if (!el) throw new Error(`#${id} が見つかりません`)
  return el as T
}

let inv: Invoice = loadInvoice(today())

const TEXT_FIELDS = ['issuerName', 'issuerAddress', 'registrationNumber', 'clientName', 'invoiceNumber', 'issueDate', 'transactionDate', 'dueDate', 'bankInfo', 'notes'] as const

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (text !== undefined) e.textContent = text // ユーザー入力は常に textContent で挿入（XSS対策）
  if (cls) e.className = cls
  return e
}

function renderItems(): void {
  const tbody = $('items')
  tbody.replaceChildren()
  inv.items.forEach((it, idx) => {
    const tr = el('tr')
    const mk = (cls: string, input: HTMLElement): void => {
      const td = el('td', undefined, cls)
      td.appendChild(input)
      tr.appendChild(td)
    }
    const name = el('input')
    name.value = it.name
    name.setAttribute('aria-label', `品名 ${idx + 1}`)
    name.dataset.f = 'name'
    const qty = el('input')
    qty.value = String(it.quantity)
    qty.inputMode = 'decimal'
    qty.setAttribute('aria-label', `数量 ${idx + 1}`)
    qty.dataset.f = 'quantity'
    const price = el('input')
    price.value = String(it.unitPrice)
    price.inputMode = 'numeric'
    price.setAttribute('aria-label', `単価 ${idx + 1}`)
    price.dataset.f = 'unitPrice'
    const rate = el('select')
    for (const [v, l] of [['10', '10%'], ['8', '8%(軽減)'], ['0', '対象外']] as const) {
      const o = el('option', l)
      o.value = v
      rate.appendChild(o)
    }
    rate.value = String(it.rate)
    rate.setAttribute('aria-label', `税率 ${idx + 1}`)
    rate.dataset.f = 'rate'
    const del = el('button', '削除', 'secondary small')
    del.type = 'button'
    del.setAttribute('aria-label', `明細 ${idx + 1} を削除`)
    del.addEventListener('click', () => {
      inv.items.splice(idx, 1)
      if (inv.items.length === 0) inv.items.push({ name: '', quantity: 1, unitPrice: 0, rate: 10 })
      renderItems()
      update()
    })
    mk('name', name)
    mk('', qty)
    mk('', price)
    mk('', rate)
    mk('', del)
    const onChange = (): void => {
      const item: Item = inv.items[idx]
      item.name = name.value
      const q = parseNumberLoose(qty.value)
      const p = parseNumberLoose(price.value)
      item.quantity = q
      item.unitPrice = p
      item.rate = Number(rate.value) as TaxRate
      update()
    }
    for (const e of [name, qty, price, rate]) e.addEventListener('input', onChange)
    tbody.appendChild(tr)
  })
}

function renderPreview(): void {
  const p = $('preview')
  p.replaceChildren()
  const t = computeTotals(inv)
  const reg = normalizeRegistrationNumber(inv.registrationNumber)
  p.appendChild(el('h2', '請求書'))
  const meta = el('div', undefined, 'meta')
  const left = el('div')
  left.appendChild(el('div', (inv.clientName || '（請求先）') + ' 御中', 'client'))
  left.appendChild(el('div', '下記のとおりご請求申し上げます。'))
  const right = el('div')
  right.appendChild(el('div', '請求書番号: ' + inv.invoiceNumber))
  right.appendChild(el('div', '発行日: ' + inv.issueDate))
  right.appendChild(el('div', '取引年月日: ' + inv.transactionDate))
  right.appendChild(el('div', inv.issuerName || '（発行者）'))
  right.appendChild(el('div', inv.issuerAddress, 'pre'))
  right.appendChild(el('div', '登録番号: ' + (reg ? reg : reg === '' ? '（未登録）' : '（形式不正）')))
  meta.append(left, right)
  p.appendChild(meta)
  p.appendChild(el('div', `ご請求額（税込）: ${formatYen(t.grandTotal)}`, 'total-line'))
  if (inv.dueDate) p.appendChild(el('div', '支払期限: ' + inv.dueDate))

  const table = el('table')
  const thead = el('thead')
  const hr = el('tr')
  for (const h of ['品名', '数量', '単価', '税率', '金額']) hr.appendChild(el('th', h))
  thead.appendChild(hr)
  table.appendChild(thead)
  const tb = el('tbody')
  for (const it of inv.items) {
    const tr = el('tr')
    const valid = Number.isFinite(it.quantity) && Number.isFinite(it.unitPrice)
    tr.appendChild(el('td', it.name))
    tr.appendChild(el('td', Number.isFinite(it.quantity) ? String(it.quantity) : '-', 'num'))
    tr.appendChild(el('td', Number.isFinite(it.unitPrice) ? formatYen(it.unitPrice) : '-', 'num'))
    tr.appendChild(el('td', it.rate === 0 ? '対象外' : it.rate === 8 ? '8%※' : '10%', 'num'))
    tr.appendChild(el('td', valid ? formatYen(lineAmount(it)) : '-', 'num'))
    tb.appendChild(tr)
  }
  table.appendChild(tb)
  p.appendChild(table)
  if (inv.items.some((i) => i.rate === 8)) p.appendChild(el('div', '※は軽減税率（8%）対象', 'notice'))

  const sum = el('table')
  const sb = el('tbody')
  const basis = inv.priceMode === 'exclusive' ? '税抜' : '税込'
  for (const r of t.byRate) {
    const tr = el('tr')
    tr.appendChild(el('td', r.rate === 0 ? '対象外 合計' : `${r.rate}%対象 合計(${basis})`))
    tr.appendChild(el('td', formatYen(r.subtotal), 'num'))
    tr.appendChild(el('td', r.rate === 0 ? '-' : `消費税 ${formatYen(r.tax)}`, 'num'))
    sb.appendChild(tr)
  }
  const gt = el('tr')
  gt.appendChild(el('td', '請求額（税込）'))
  gt.appendChild(el('td', formatYen(t.grandTotal), 'num'))
  gt.appendChild(el('td', `消費税合計 ${formatYen(t.taxTotal)}`, 'num'))
  sb.appendChild(gt)
  sum.appendChild(sb)
  p.appendChild(sum)
  if (inv.bankInfo) {
    p.appendChild(el('div', '振込先', 'notice'))
    p.appendChild(el('div', inv.bankInfo, 'pre'))
  }
  if (inv.notes) {
    p.appendChild(el('div', '備考', 'notice'))
    p.appendChild(el('div', inv.notes, 'pre'))
  }
}

function update(): void {
  saveInvoice(inv)
  renderPreview()
}

function syncForm(): void {
  for (const f of TEXT_FIELDS) ($(f) as HTMLInputElement).value = inv[f]
  ;($('priceMode') as HTMLSelectElement).value = inv.priceMode
  ;($('rounding') as HTMLSelectElement).value = inv.rounding
  renderItems()
  renderPreview()
}

function showErrors(errors: string[]): void {
  const box = $('errors')
  box.replaceChildren(...errors.map((e) => el('p', e)))
}

for (const f of TEXT_FIELDS) {
  $(f).addEventListener('input', () => {
    inv[f] = ($(f) as HTMLInputElement).value
    update()
  })
}
$('priceMode').addEventListener('change', () => {
  inv.priceMode = ($('priceMode') as HTMLSelectElement).value as Invoice['priceMode']
  update()
})
$('rounding').addEventListener('change', () => {
  inv.rounding = ($('rounding') as HTMLSelectElement).value as Invoice['rounding']
  update()
})
$('add-item').addEventListener('click', () => {
  inv.items.push({ name: '', quantity: 1, unitPrice: 0, rate: 10 })
  renderItems()
  update()
})

function checked(): boolean {
  const errors = validateInvoice(inv)
  showErrors(errors)
  return errors.length === 0
}

$('print').addEventListener('click', () => {
  if (checked()) window.print()
})
$('export-csv').addEventListener('click', () => {
  if (checked()) download(buildInvoiceCsvBlob(inv), safeFileName(inv.invoiceNumber, inv.issueDate, 'csv'))
})
$('export-json').addEventListener('click', () => {
  download(invoiceToJsonBlob(inv), safeFileName(inv.invoiceNumber, inv.issueDate, 'json'))
})
$('import-json').addEventListener('click', () => $('import-file').click())
$('import-file').addEventListener('change', async (ev) => {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    inv = parseInvoiceJsonText(await file.text(), today())
    showErrors([])
    syncForm()
    update()
  } catch (e) {
    showErrors([e instanceof Error ? e.message : 'インポートに失敗しました。'])
  }
  input.value = ''
})
$('reset').addEventListener('click', () => {
  if (window.confirm('入力内容をすべてクリアしますか？（元に戻せません）')) {
    inv = parseInvoiceJsonText('{}', today())
    showErrors([])
    syncForm()
    update()
  }
})

syncForm()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => undefined)
}
