import './style.css'
import { MAX_LINE_YEN, calcTotals, formatYen, isValidRegistrationNumber, lineAmountYen, normalizeRegistrationNumber, parseNumber, type Rounding, type TaxRate } from './calc'
import { EMPTY_ISSUER, parseAppData, type AppData, type Invoice } from './model'
import { dataToJsonBlob, jsonDownloadFileName, loadData, saveData, ymd } from './storage'
import { buildInvoicesCsvBlob, csvFileName } from './csv'

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

// 静的なテンプレートのみ innerHTML を使用（ユーザー入力は一切含めない）
app.innerHTML = `
<div class="no-print">
  <h1>インボイス請求書メーカー</h1>
  <p class="subtitle">適格請求書（インボイス）の記載事項に沿った請求書を作成し、印刷／PDF保存できます。</p>
  <div>
    <span class="badge">登録不要</span>
    <span class="badge">入力データは外部送信されません</span>
    <span class="badge">オフラインでも利用可能</span>
  </div>
  <p class="note">※ 本ツールは書類作成の補助です。税務・法律上の判断は税理士等の専門家または国税庁の情報でご確認ください。</p>
</div>
<div class="layout">
  <section class="editor no-print" aria-label="入力">
    <h2>発行者（あなた）の情報</h2>
    <div class="field"><label for="issuer-name">氏名または名称</label><input id="issuer-name" type="text" maxlength="200" /></div>
    <div class="field"><label for="issuer-reg">適格請求書発行事業者の登録番号（T＋13桁）</label><input id="issuer-reg" type="text" maxlength="30" placeholder="T1234567890123" /><div class="hint" id="reg-hint"></div></div>
    <div class="field"><label for="issuer-address">住所</label><input id="issuer-address" type="text" maxlength="300" /></div>
    <div class="field"><label for="issuer-contact">連絡先（電話・メール）</label><input id="issuer-contact" type="text" maxlength="200" /></div>
    <div class="field"><label for="issuer-bank">振込先</label><textarea id="issuer-bank" rows="2" maxlength="500"></textarea></div>

    <h2>請求書の内容</h2>
    <div class="field"><label for="inv-client">請求先（御中・様は自動付与しません。必要なら入力）</label><input id="inv-client" type="text" maxlength="200" /></div>
    <div class="grid2">
      <div class="field"><label for="inv-number">請求番号</label><input id="inv-number" type="text" maxlength="60" /></div>
      <div class="field"><label for="inv-date">請求日（取引年月日）</label><input id="inv-date" type="date" /></div>
      <div class="field"><label for="inv-due">支払期限</label><input id="inv-due" type="date" /></div>
      <div class="field"><label for="inv-rounding">消費税の端数処理</label>
        <select id="inv-rounding"><option value="floor">切り捨て</option><option value="round">四捨五入</option><option value="ceil">切り上げ</option></select></div>
    </div>
    <h3>明細（単価は税抜）</h3>
    <div id="lines"></div>
    <div class="actions"><button type="button" class="secondary" id="add-line">明細を追加</button></div>
    <div class="field"><label for="inv-notes">備考</label><textarea id="inv-notes" rows="2" maxlength="1000"></textarea></div>
    <div class="errors" id="errors" role="alert"></div>
    <div class="actions">
      <button type="button" id="save">この請求書を保存</button>
      <button type="button" class="secondary" id="new-invoice">新しい請求書</button>
      <button type="button" id="print">印刷／PDFとして保存</button>
    </div>
    <div class="status" id="status" role="status"></div>

    <h2>保存済みの請求書</h2>
    <ul id="saved-list" class="saved"></ul>
    <div class="actions">
      <button type="button" class="secondary" id="export-csv">一覧をCSVでダウンロード</button>
      <button type="button" class="secondary" id="export-json">バックアップ(JSON)</button>
      <button type="button" class="secondary" id="import-json">バックアップを読み込む</button>
      <input type="file" id="import-file" accept="application/json,.json" class="hidden" />
    </div>
    <p class="note">データはこのブラウザ内にのみ保存されます。ブラウザのデータ削除で消えるため、定期的にJSONでバックアップしてください。</p>
  </section>
  <section class="preview-wrap" aria-label="プレビュー">
    <div class="no-print preview-title">プレビュー</div>
    <article id="preview" class="doc"></article>
  </section>
</div>
`

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id)
  if (!el) throw new Error(`#${id} が見つかりません`)
  return el as T
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (text !== undefined) e.textContent = text
  if (cls) e.className = cls
  return e
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

function fmtDate(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : ''
}

const data: AppData = loadData()
let draft: Invoice = blankInvoice()
// 明細ごとの入力テキスト（不正入力の検出用）
let rawLines: { qty: string; unit: string }[] = []

function nextNumber(date: string): string {
  const base = 'INV-' + date.replace(/-/g, '')
  let n = data.invoices.length + 1
  const used = new Set(data.invoices.map((i) => i.number))
  while (used.has(`${base}-${String(n).padStart(3, '0')}`)) n++
  return `${base}-${String(n).padStart(3, '0')}`
}

function blankInvoice(): Invoice {
  const today = ymd(new Date())
  return {
    id: newId(), number: '', issueDate: today, dueDate: '', clientName: '', notes: '', rounding: 'floor',
    lines: [{ description: '', quantity: 1, unitPriceYen: 0, taxRate: 10 }],
  }
}

function setStatus(msg: string): void {
  $('status').textContent = msg
}

function issuerFromForm() {
  return {
    name: $<HTMLInputElement>('issuer-name').value,
    registrationNumber: $<HTMLInputElement>('issuer-reg').value,
    address: $<HTMLInputElement>('issuer-address').value,
    contact: $<HTMLInputElement>('issuer-contact').value,
    bank: $<HTMLTextAreaElement>('issuer-bank').value,
  }
}

function fillForm(): void {
  const i = data.issuer
  $<HTMLInputElement>('issuer-name').value = i.name
  $<HTMLInputElement>('issuer-reg').value = i.registrationNumber
  $<HTMLInputElement>('issuer-address').value = i.address
  $<HTMLInputElement>('issuer-contact').value = i.contact
  $<HTMLTextAreaElement>('issuer-bank').value = i.bank
  $<HTMLInputElement>('inv-client').value = draft.clientName
  $<HTMLInputElement>('inv-number').value = draft.number || nextNumber(draft.issueDate)
  draft.number = $<HTMLInputElement>('inv-number').value
  $<HTMLInputElement>('inv-date').value = draft.issueDate
  $<HTMLInputElement>('inv-due').value = draft.dueDate
  $<HTMLSelectElement>('inv-rounding').value = draft.rounding
  $<HTMLTextAreaElement>('inv-notes').value = draft.notes
  rawLines = draft.lines.map((l) => ({ qty: String(l.quantity), unit: String(l.unitPriceYen) }))
  renderLines()
  update()
}

function renderLines(): void {
  const box = $('lines')
  box.replaceChildren()
  draft.lines.forEach((line, idx) => {
    const row = el('div', undefined, 'line')
    const desc = el('input')
    desc.type = 'text'; desc.maxLength = 200; desc.value = line.description
    desc.placeholder = '品名（例: Webサイト制作費）'
    desc.setAttribute('aria-label', `品名${idx + 1}`)
    desc.addEventListener('input', () => { line.description = desc.value; update() })
    const qty = el('input')
    qty.type = 'text'; qty.inputMode = 'decimal'; qty.value = rawLines[idx].qty
    qty.setAttribute('aria-label', `数量${idx + 1}`)
    qty.addEventListener('input', () => { rawLines[idx].qty = qty.value; update() })
    const unit = el('input')
    unit.type = 'text'; unit.inputMode = 'decimal'; unit.value = rawLines[idx].unit
    unit.setAttribute('aria-label', `単価${idx + 1}`)
    unit.addEventListener('input', () => { rawLines[idx].unit = unit.value; update() })
    const rate = el('select')
    rate.setAttribute('aria-label', `税率${idx + 1}`)
    for (const [v, t] of [['10', '10%'], ['8', '8%（軽減）'], ['0', '非課税・不課税']] as const) {
      const o = el('option', t); o.value = v; rate.append(o)
    }
    rate.value = String(line.taxRate)
    rate.addEventListener('change', () => { line.taxRate = Number(rate.value) as TaxRate; update() })
    const del = el('button', '削除', 'secondary small')
    del.type = 'button'
    del.setAttribute('aria-label', `明細${idx + 1}を削除`)
    del.addEventListener('click', () => {
      if (draft.lines.length === 1) return
      draft.lines.splice(idx, 1); rawLines.splice(idx, 1); renderLines(); update()
    })
    row.append(desc, qty, unit, rate, del)
    box.append(row)
  })
}

// 入力テキストを数値へ反映し、エラー一覧を返す
function syncAndValidate(): string[] {
  const errors: string[] = []
  draft.lines.forEach((l, idx) => {
    const q = parseNumber(rawLines[idx].qty)
    const u = parseNumber(rawLines[idx].unit)
    if (Number.isNaN(q) || Math.abs(q) > 1e7) errors.push(`明細${idx + 1}: 数量は数値で入力してください`)
    if (Number.isNaN(u) || Math.abs(u) > 1e10) errors.push(`明細${idx + 1}: 単価は数値で入力してください`)
    l.quantity = Number.isNaN(q) ? 0 : Math.round(q * 1000) / 1000
    l.unitPriceYen = Number.isNaN(u) ? 0 : Math.round(u)
    if (Math.abs(l.quantity * l.unitPriceYen) > MAX_LINE_YEN) errors.push(`明細${idx + 1}: 金額が大きすぎます（上限 ${MAX_LINE_YEN.toLocaleString('ja-JP')}円）`)
  })
  return errors
}

function issuingProblems(): string[] {
  const p: string[] = []
  if (!data.issuer.name.trim()) p.push('発行者の氏名または名称を入力してください')
  if (!isValidRegistrationNumber(data.issuer.registrationNumber)) p.push('登録番号（T＋13桁）が未入力または形式不正です（適格請求書の要件を満たしません）')
  if (!draft.clientName.trim()) p.push('請求先を入力してください')
  if (!draft.issueDate) p.push('請求日（取引年月日）を入力してください')
  if (draft.issueDate && draft.dueDate && draft.dueDate < draft.issueDate) p.push('支払期限が請求日より前になっています')
  if (!draft.lines.some((l) => l.description.trim())) p.push('明細の品名を1行以上入力してください')
  return p
}

function update(): void {
  Object.assign(data.issuer, issuerFromForm())
  draft.clientName = $<HTMLInputElement>('inv-client').value
  draft.number = $<HTMLInputElement>('inv-number').value
  draft.issueDate = $<HTMLInputElement>('inv-date').value
  draft.dueDate = $<HTMLInputElement>('inv-due').value
  draft.rounding = $<HTMLSelectElement>('inv-rounding').value as Rounding
  draft.notes = $<HTMLTextAreaElement>('inv-notes').value
  const errors = syncAndValidate()
  const hint = $('reg-hint')
  const reg = data.issuer.registrationNumber
  hint.textContent = reg === '' ? '' : isValidRegistrationNumber(reg) ? '形式OK（国税庁の公表サイトでの照合は別途お願いします）' : 'T＋13桁の数字で入力してください'
  const problems = issuingProblems()
  const box = $('errors')
  box.replaceChildren(...[...errors, ...problems].map((m) => el('div', m)))
  renderPreview(problems.length === 0 && errors.length === 0)
}

function renderPreview(ok: boolean): void {
  const root = $('preview')
  root.replaceChildren()
  const t = calcTotals(draft.lines, draft.rounding)
  const hasReduced = draft.lines.some((l) => l.taxRate === 8 && l.description.trim())
  if (!ok) root.append(el('div', '※ 未入力または要件を満たさない項目があります。このままでは適格請求書になりません。', 'warn no-print'))
  root.append(el('h2', '請求書', 'doc-title'))
  const head = el('div', undefined, 'doc-head')
  const to = el('div')
  to.append(el('div', draft.clientName ? `${draft.clientName}` : '（請求先）', 'to-name'))
  const meta = el('div', undefined, 'meta')
  meta.append(el('div', `請求番号: ${draft.number}`), el('div', `請求日: ${fmtDate(draft.issueDate)}`))
  if (draft.dueDate) meta.append(el('div', `支払期限: ${fmtDate(draft.dueDate)}`))
  to.append(meta)
  const from = el('div', undefined, 'from')
  const i = data.issuer
  from.append(el('div', i.name || '（発行者名）', 'from-name'))
  if (i.registrationNumber) from.append(el('div', `登録番号: ${normalizeRegistrationNumber(i.registrationNumber)}`))
  if (i.address) from.append(el('div', i.address))
  if (i.contact) from.append(el('div', i.contact))
  head.append(to, from)
  root.append(head)
  root.append(el('div', `ご請求金額（税込）: ${formatYen(t.totalYen)}`, 'grand'))

  const table = el('table', undefined, 'items')
  const thead = el('thead'); const hr = el('tr')
  for (const h of ['品名', '数量', '単価', '税率', '金額（税抜）']) hr.append(el('th', h))
  thead.append(hr); table.append(thead)
  const tb = el('tbody')
  for (const l of draft.lines) {
    if (!l.description.trim()) continue
    const tr = el('tr')
    const mark = l.taxRate === 8 ? '※' : ''
    tr.append(
      el('td', mark + l.description), el('td', String(l.quantity), 'num'), el('td', formatYen(l.unitPriceYen), 'num'),
      el('td', l.taxRate === 0 ? '非課税等' : `${l.taxRate}%`, 'num'),
      el('td', formatYen(lineAmountYen(l, draft.rounding)), 'num'),
    )
    tb.append(tr)
  }
  table.append(tb); root.append(table)
  if (hasReduced) root.append(el('div', '※ は軽減税率（8%）対象の品目です。', 'small'))

  const sum = el('table', undefined, 'sum')
  for (const r of t.byRate) {
    if (r.subtotalYen === 0 && r.taxYen === 0 && !draft.lines.some((l) => l.taxRate === r.taxRate && l.description.trim())) continue
    const tr = el('tr')
    if (r.taxRate === 0) tr.append(el('th', '非課税・不課税 対象'), el('td', formatYen(r.subtotalYen), 'num'))
    else tr.append(el('th', `${r.taxRate}%対象${r.taxRate === 8 ? '（軽減）' : ''} 税抜 ${formatYen(r.subtotalYen)}`), el('td', `消費税 ${formatYen(r.taxYen)}`, 'num'))
    sum.append(tr)
  }
  const total = el('tr', undefined, 'total')
  total.append(el('th', '合計（税込）'), el('td', formatYen(t.totalYen), 'num'))
  sum.append(total)
  root.append(sum)
  if (i.bank) { root.append(el('h3', '振込先')); root.append(el('div', i.bank, 'pre')) }
  if (draft.notes) { root.append(el('h3', '備考')); root.append(el('div', draft.notes, 'pre')) }
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function renderSaved(): void {
  const ul = $('saved-list')
  ul.replaceChildren()
  if (data.invoices.length === 0) { ul.append(el('li', '保存済みの請求書はありません。', 'empty')); return }
  for (const inv of data.invoices) {
    const li = el('li')
    const t = calcTotals(inv.lines, inv.rounding)
    li.append(el('span', `${inv.number} / ${inv.clientName || '（請求先未入力）'} / ${formatYen(t.totalYen)}`))
    const open = el('button', '開く', 'secondary small'); open.type = 'button'
    open.addEventListener('click', () => { draft = structuredClone(inv); fillForm(); setStatus(`${inv.number} を開きました`) })
    const del = el('button', '削除', 'secondary small'); del.type = 'button'
    del.addEventListener('click', () => {
      if (!confirm(`${inv.number} を削除しますか？`)) return
      data.invoices = data.invoices.filter((x) => x.id !== inv.id)
      persist(); renderSaved(); setStatus('削除しました')
    })
    li.append(open, del); ul.append(li)
  }
}

function persist(): void {
  if (!saveData(data)) setStatus('このブラウザでは保存できませんでした。JSONバックアップをご利用ください。')
}

$('add-line').addEventListener('click', () => {
  draft.lines.push({ description: '', quantity: 1, unitPriceYen: 0, taxRate: 10 })
  rawLines.push({ qty: '1', unit: '0' }); renderLines(); update()
})
for (const id of ['issuer-name', 'issuer-reg', 'issuer-address', 'issuer-contact', 'issuer-bank', 'inv-client', 'inv-number', 'inv-date', 'inv-due', 'inv-rounding', 'inv-notes'])
  $(id).addEventListener('input', update)

$('save').addEventListener('click', () => {
  update()
  if (!draft.number.trim()) { setStatus('請求番号を入力してください'); return }
  const copy = structuredClone(draft)
  const idx = data.invoices.findIndex((x) => x.id === copy.id)
  if (idx >= 0) data.invoices[idx] = copy
  else data.invoices.push(copy)
  persist(); renderSaved(); setStatus(`${copy.number} を保存しました`)
})
$('new-invoice').addEventListener('click', () => { draft = blankInvoice(); fillForm(); setStatus('新しい請求書を作成します') })
$('print').addEventListener('click', () => { update(); window.print() })
$('export-csv').addEventListener('click', () => download(buildInvoicesCsvBlob(data.invoices), csvFileName()))
$('export-json').addEventListener('click', () => { update(); persist(); download(dataToJsonBlob(data), jsonDownloadFileName()) })
$('import-json').addEventListener('click', () => $<HTMLInputElement>('import-file').click())
$('import-file').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error('ファイルが大きすぎます')
    const imported = parseAppData(await file.text())
    data.issuer = imported.issuer; data.invoices = imported.invoices
    persist(); draft = blankInvoice(); fillForm(); renderSaved()
    setStatus(`バックアップを読み込みました（請求書${imported.invoices.length}件）`)
  } catch (err) {
    setStatus(`読み込みに失敗しました: ${err instanceof Error ? err.message : '不明なエラー'}`)
  } finally {
    input.value = ''
  }
})

if (!data.issuer) data.issuer = { ...EMPTY_ISSUER }
fillForm()
renderSaved()

if ('serviceWorker' in navigator && location.protocol !== 'file:' && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* 未対応環境では無視 */ })
}
