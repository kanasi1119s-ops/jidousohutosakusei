import './style.css'
import { calculate, lineAmount, taxRateLabel, type LineItem, type PriceMode, type Rounding, type TaxRate } from './calc'
import {
  endOfNextMonthIso,
  escapeHtml,
  formatDateJa,
  formatNumber,
  formatYen,
  normalizeRegistrationNumber,
  parseNumber,
  todayIso,
} from './format'
import {
  backupFileName,
  dataToJsonBlob,
  loadData,
  newId,
  parseBackupText,
  saveData,
  type AppData,
  type Invoice,
  type Issuer,
} from './storage'
import { buildInvoicesCsvBlob, csvDownloadFileName } from './csv'
import { validateInvoice } from './validate'

const appEl = document.getElementById('app')
if (!appEl) throw new Error('#app 要素が見つかりません')
const app: HTMLElement = appEl

let data: AppData = loadData()

function newItem(): LineItem {
  return { id: newId(), name: '', quantity: 1, unitPrice: 0, taxRate: 10 }
}

function nextInvoiceNumber(date: string): string {
  const prefix = date.replace(/-/g, '')
  const used = data.invoices.filter((i) => i.number.startsWith(prefix + '-')).length
  return `${prefix}-${String(used + 1).padStart(2, '0')}`
}

function createInvoice(): Invoice {
  const today = todayIso()
  return {
    id: newId(),
    number: nextInvoiceNumber(today),
    issueDate: today,
    dueDate: endOfNextMonthIso(today),
    clientName: '',
    subject: '',
    notes: '',
    items: [newItem()],
    priceMode: 'exclusive',
    rounding: 'floor',
    withholding: false,
    updatedAt: new Date().toISOString(),
  }
}

function current(): Invoice {
  let inv = data.invoices.find((i) => i.id === data.currentId)
  if (!inv) {
    inv = data.invoices[0]
  }
  if (!inv) {
    inv = createInvoice()
    data.invoices.push(inv)
  }
  data.currentId = inv.id
  return inv
}

app.innerHTML = `
  <header class="no-print app-header">
    <h1>請求書メーカー</h1>
    <p class="subtitle">適格請求書（インボイス）の記載事項に対応した請求書を作成し、PDFで保存できます。</p>
    <div>
      <span class="badge">登録不要</span>
      <span class="badge">入力データは外部送信されません</span>
      <span class="badge">オフラインでも利用可能</span>
    </div>
  </header>
  <div class="layout">
    <aside class="no-print panel" id="list-panel" aria-label="請求書一覧">
      <h2>請求書一覧</h2>
      <button type="button" id="btn-new">新規作成</button>
      <ul id="invoice-list" class="invoice-list"></ul>
      <h3>データの保存・バックアップ</h3>
      <p class="hint">データはこのブラウザ内にだけ保存されます。ブラウザの履歴・サイトデータを消すと失われるため、定期的にバックアップしてください。</p>
      <div class="stack">
        <button type="button" class="secondary" id="btn-export-json">バックアップ(JSON)を保存</button>
        <button type="button" class="secondary" id="btn-import-json">バックアップを読み込む</button>
        <input type="file" id="import-file" accept="application/json,.json" class="hidden" />
        <button type="button" class="secondary" id="btn-export-csv">請求書一覧をCSVで保存</button>
      </div>
      <p id="status" class="hint" role="status" aria-live="polite"></p>
    </aside>
    <main>
      <section class="no-print panel" aria-labelledby="h-issuer">
        <details id="issuer-details">
          <summary id="h-issuer">発行者情報（あなたの情報）</summary>
          <div class="grid">
            <div class="field"><label for="i-name">氏名または名称</label><input id="i-name" data-issuer="name" autocomplete="off" /></div>
            <div class="field"><label for="i-registrationNumber">登録番号（T＋13桁）</label><input id="i-registrationNumber" data-issuer="registrationNumber" placeholder="T1234567890123" autocomplete="off" /></div>
            <div class="field wide"><label for="i-address">住所</label><input id="i-address" data-issuer="address" autocomplete="off" /></div>
            <div class="field"><label for="i-phone">電話番号</label><input id="i-phone" data-issuer="phone" autocomplete="off" /></div>
            <div class="field"><label for="i-email">メールアドレス</label><input id="i-email" data-issuer="email" autocomplete="off" /></div>
            <div class="field wide"><label for="i-bank">振込先</label><textarea id="i-bank" data-issuer="bank" rows="2"></textarea></div>
          </div>
        </details>
      </section>

      <section class="no-print panel" aria-labelledby="h-invoice">
        <h2 id="h-invoice">請求書の内容</h2>
        <div class="grid">
          <div class="field"><label for="f-clientName">請求先（取引先名）</label><input id="f-clientName" data-field="clientName" autocomplete="off" /></div>
          <div class="field"><label for="f-number">請求書番号</label><input id="f-number" data-field="number" autocomplete="off" /></div>
          <div class="field"><label for="f-issueDate">発行日</label><input id="f-issueDate" type="date" data-field="issueDate" /></div>
          <div class="field"><label for="f-dueDate">支払期限</label><input id="f-dueDate" type="date" data-field="dueDate" /></div>
          <div class="field wide"><label for="f-subject">件名</label><input id="f-subject" data-field="subject" autocomplete="off" /></div>
        </div>

        <h3>明細</h3>
        <div class="table-wrap">
          <table class="items" id="items-table">
            <thead>
              <tr><th>品名</th><th>数量</th><th>単価（円）</th><th>税率</th><th>金額</th><th><span class="sr-only">削除</span></th></tr>
            </thead>
            <tbody id="items-body"></tbody>
          </table>
        </div>
        <button type="button" class="secondary" id="btn-add-item">明細を追加</button>

        <div class="grid options">
          <div class="field"><label for="f-priceMode">単価の入力方法</label>
            <select id="f-priceMode" data-field="priceMode"><option value="exclusive">税抜価格で入力</option><option value="inclusive">税込価格で入力</option></select></div>
          <div class="field"><label for="f-rounding">端数処理</label>
            <select id="f-rounding" data-field="rounding"><option value="floor">切り捨て</option><option value="round">四捨五入</option><option value="ceil">切り上げ</option></select></div>
          <div class="field check"><label><input type="checkbox" id="f-withholding" data-field="withholding" /> 源泉徴収を差し引く（報酬・料金等）</label></div>
          <div class="field wide"><label for="f-notes">備考</label><textarea id="f-notes" data-field="notes" rows="2"></textarea></div>
        </div>
        <div class="actions">
          <button type="button" id="btn-print">印刷 / PDFで保存</button>
          <button type="button" class="secondary" id="btn-duplicate">この請求書を複製</button>
          <button type="button" class="danger" id="btn-delete">この請求書を削除</button>
        </div>
      </section>

      <section class="no-print warnings" id="warnings" aria-live="polite" aria-label="発行前の確認事項"></section>

      <section aria-labelledby="h-preview">
        <h2 id="h-preview" class="no-print">プレビュー</h2>
        <div id="preview" class="sheet"></div>
      </section>
    </main>
  </div>
  <footer class="no-print app-footer">
    <p>本サイトの計算結果は一般的な試算であり、税務・法律上の助言ではありません。最終的な記載内容・税額は、国税庁の公表資料や税理士等の専門家にご確認ください。</p>
  </footer>
`

const $ = <T extends HTMLElement>(sel: string): T => {
  const el = app.querySelector<T>(sel)
  if (!el) throw new Error(`要素が見つかりません: ${sel}`)
  return el
}

function setStatus(msg: string): void {
  $('#status').textContent = msg
}

function persist(): void {
  const inv = current()
  inv.updatedAt = new Date().toISOString()
  const ok = saveData(data)
  setStatus(ok ? '自動保存しました。' : '保存できませんでした（ブラウザのストレージが使えない状態です）。バックアップを保存してください。')
}

function fillForm(): void {
  const inv = current()
  for (const el of app.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-field]')) {
    const key = el.dataset.field as keyof Invoice
    if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = inv[key] === true
    else el.value = String(inv[key] ?? '')
  }
  for (const el of app.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-issuer]')) {
    el.value = data.issuer[el.dataset.issuer as keyof Issuer] ?? ''
  }
}

function renderItems(): void {
  const inv = current()
  const body = $('#items-body')
  body.innerHTML = inv.items
    .map(
      (it, idx) => `
    <tr data-item-id="${escapeHtml(it.id)}">
      <td data-label="品名"><input aria-label="品名 ${idx + 1}行目" data-item="name" value="${escapeHtml(it.name)}" autocomplete="off" /></td>
      <td data-label="数量"><input aria-label="数量 ${idx + 1}行目" data-item="quantity" inputmode="decimal" value="${escapeHtml(formatNumber(it.quantity))}" /></td>
      <td data-label="単価"><input aria-label="単価 ${idx + 1}行目" data-item="unitPrice" inputmode="decimal" value="${escapeHtml(formatNumber(it.unitPrice))}" /></td>
      <td data-label="税率"><select aria-label="税率 ${idx + 1}行目" data-item="taxRate">
        ${([10, 8, 0] as TaxRate[]).map((r) => `<option value="${r}"${it.taxRate === r ? ' selected' : ''}>${escapeHtml(taxRateLabel(r))}</option>`).join('')}
      </select></td>
      <td data-label="金額" class="num" data-amount>${escapeHtml(formatYen(lineAmount(it, inv.rounding)))}</td>
      <td><button type="button" class="secondary small" data-remove aria-label="${idx + 1}行目を削除">削除</button></td>
    </tr>`,
    )
    .join('')
}

function refreshAmounts(): void {
  const inv = current()
  for (const row of app.querySelectorAll<HTMLElement>('tr[data-item-id]')) {
    const it = inv.items.find((i) => i.id === row.dataset.itemId)
    const cell = row.querySelector('[data-amount]')
    if (it && cell) cell.textContent = formatYen(lineAmount(it, inv.rounding))
  }
}

function renderList(): void {
  const list = $('#invoice-list')
  const sorted = [...data.invoices].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  list.innerHTML = sorted
    .map((inv) => {
      const r = calculate(inv)
      const active = inv.id === data.currentId
      return `<li><button type="button" class="list-item${active ? ' active' : ''}" data-open="${escapeHtml(inv.id)}"${active ? ' aria-current="true"' : ''}>
        <span class="li-title">${escapeHtml(inv.clientName || '（請求先未入力）')}</span>
        <span class="li-meta">${escapeHtml(inv.number)} ／ ${escapeHtml(formatYen(r.billedAmount))}</span>
      </button></li>`
    })
    .join('')
}

function renderWarnings(): void {
  const warnings = validateInvoice(current(), data.issuer)
  const box = $('#warnings')
  box.innerHTML = warnings.length
    ? `<h2>発行前の確認事項</h2><ul>${warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`
    : ''
}

function multiline(s: string): string {
  return escapeHtml(s).replace(/\r?\n/g, '<br>')
}

function renderPreview(): void {
  const inv = current()
  const iss = data.issuer
  const r = calculate(inv)
  const reg = normalizeRegistrationNumber(iss.registrationNumber) ?? iss.registrationNumber
  const incl = inv.priceMode === 'inclusive'
  const hasReduced = inv.items.some((i) => i.taxRate === 8)

  const rows = inv.items
    .map(
      (it) => `<tr>
      <td>${escapeHtml(it.name)}${it.taxRate === 8 ? ' <span class="mark">※</span>' : ''}</td>
      <td class="num">${escapeHtml(formatNumber(it.quantity))}</td>
      <td class="num">${escapeHtml(formatYen(it.unitPrice))}</td>
      <td class="num">${it.taxRate === 0 ? '非課税' : it.taxRate + '%'}</td>
      <td class="num">${escapeHtml(formatYen(lineAmount(it, inv.rounding)))}</td></tr>`,
    )
    .join('')

  const breakdown = r.groups
    .map(
      (g) => `<tr>
      <td>${escapeHtml(taxRateLabel(g.taxRate))}対象</td>
      <td class="num">${escapeHtml(formatYen(g.taxableAmount))}</td>
      <td class="num">${g.taxRate === 0 ? '-' : escapeHtml(formatYen(g.taxAmount))}</td>
      <td class="num">${escapeHtml(formatYen(g.inclusiveAmount))}</td></tr>`,
    )
    .join('')

  $('#preview').innerHTML = `
    <div class="sheet-head">
      <h2 class="sheet-title">請求書</h2>
      <dl class="sheet-meta">
        <div><dt>請求書番号</dt><dd>${escapeHtml(inv.number)}</dd></div>
        <div><dt>発行日</dt><dd>${escapeHtml(formatDateJa(inv.issueDate))}</dd></div>
      </dl>
    </div>
    <div class="sheet-parties">
      <div class="client">
        <p class="client-name">${escapeHtml(inv.clientName)}${inv.clientName ? ' 御中' : ''}</p>
        ${inv.subject ? `<p>件名: ${escapeHtml(inv.subject)}</p>` : ''}
        <p class="bill-label">ご請求金額${r.withholdingTax > 0 ? '（源泉徴収後）' : ''}（税込）</p>
        <p class="bill-amount">${escapeHtml(formatYen(r.billedAmount))}</p>
        ${inv.dueDate ? `<p>お支払期限: ${escapeHtml(formatDateJa(inv.dueDate))}</p>` : ''}
      </div>
      <div class="issuer">
        <p class="issuer-name">${escapeHtml(iss.name)}</p>
        ${iss.address ? `<p>${multiline(iss.address)}</p>` : ''}
        ${iss.phone ? `<p>TEL: ${escapeHtml(iss.phone)}</p>` : ''}
        ${iss.email ? `<p>${escapeHtml(iss.email)}</p>` : ''}
        ${reg ? `<p>登録番号: ${escapeHtml(reg)}</p>` : ''}
      </div>
    </div>
    <table class="sheet-table">
      <thead><tr><th>品名</th><th>数量</th><th>単価${incl ? '（税込）' : '（税抜）'}</th><th>税率</th><th>金額${incl ? '（税込）' : '（税抜）'}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${hasReduced ? '<p class="small-note">※ は軽減税率（8%）の対象品目です。</p>' : ''}
    <table class="sheet-table breakdown">
      <thead><tr><th>税率区分</th><th>対価の額（税抜）</th><th>消費税額等</th><th>税込金額</th></tr></thead>
      <tbody>${breakdown}</tbody>
    </table>
    <table class="totals">
      <tr><th>小計（税抜）</th><td>${escapeHtml(formatYen(r.subtotalExcl))}</td></tr>
      <tr><th>消費税額等 合計</th><td>${escapeHtml(formatYen(r.taxTotal))}</td></tr>
      <tr><th>合計（税込）</th><td>${escapeHtml(formatYen(r.total))}</td></tr>
      ${r.withholdingTax > 0 ? `<tr><th>源泉徴収税額</th><td>-${escapeHtml(formatYen(r.withholdingTax))}</td></tr>` : ''}
      <tr class="grand"><th>ご請求額</th><td>${escapeHtml(formatYen(r.billedAmount))}</td></tr>
    </table>
    ${iss.bank ? `<div class="sheet-block"><h3>お振込先</h3><p>${multiline(iss.bank)}</p></div>` : ''}
    ${inv.notes ? `<div class="sheet-block"><h3>備考</h3><p>${multiline(inv.notes)}</p></div>` : ''}
  `
}

function refreshDerived(): void {
  refreshAmounts()
  renderPreview()
  renderWarnings()
  renderList()
}

function renderAll(): void {
  fillForm()
  renderItems()
  refreshDerived()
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

// ---- イベント ----

app.addEventListener('input', (e) => {
  const t = e.target as HTMLElement
  const inv = current()
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) {
    if (t.dataset.field) {
      const key = t.dataset.field
      if (t instanceof HTMLInputElement && t.type === 'checkbox') inv.withholding = t.checked
      else if (key === 'priceMode') inv.priceMode = t.value as PriceMode
      else if (key === 'rounding') inv.rounding = t.value as Rounding
      else (inv as unknown as Record<string, string>)[key] = t.value
    } else if (t.dataset.issuer) {
      data.issuer[t.dataset.issuer as keyof Issuer] = t.value
    } else if (t.dataset.item) {
      const row = t.closest<HTMLElement>('tr[data-item-id]')
      const it = inv.items.find((i) => i.id === row?.dataset.itemId)
      if (!it) return
      const key = t.dataset.item
      if (key === 'name') it.name = t.value
      else if (key === 'taxRate') it.taxRate = Number(t.value) as TaxRate
      else {
        const n = parseNumber(t.value)
        const bad = Number.isNaN(n)
        t.setAttribute('aria-invalid', bad ? 'true' : 'false')
        if (key === 'quantity') it.quantity = bad ? 0 : n
        else it.unitPrice = bad ? 0 : n
      }
    } else {
      return
    }
    persist()
    refreshDerived()
  }
})

// 数値欄は入力確定時に半角・カンマ区切りへ整える（全角入力の見た目を揃える）
app.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement
  if (t.dataset?.item === 'quantity' || t.dataset?.item === 'unitPrice') {
    const n = parseNumber(t.value)
    if (!Number.isNaN(n)) t.value = formatNumber(n)
  }
})

app.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('button')
  if (!t) return
  const inv = current()

  if (t.id === 'btn-new') {
    const created = createInvoice()
    data.invoices.push(created)
    data.currentId = created.id
    persist()
    renderAll()
  } else if (t.dataset.open) {
    data.currentId = t.dataset.open
    saveData(data)
    renderAll()
  } else if (t.id === 'btn-add-item') {
    inv.items.push(newItem())
    persist()
    renderItems()
    refreshDerived()
  } else if (t.dataset.remove !== undefined) {
    const row = t.closest<HTMLElement>('tr[data-item-id]')
    inv.items = inv.items.filter((i) => i.id !== row?.dataset.itemId)
    persist()
    renderItems()
    refreshDerived()
  } else if (t.id === 'btn-duplicate') {
    const today = todayIso()
    const copy: Invoice = {
      ...inv,
      id: newId(),
      number: nextInvoiceNumber(today),
      issueDate: today,
      dueDate: endOfNextMonthIso(today),
      items: inv.items.map((i) => ({ ...i, id: newId() })),
      updatedAt: new Date().toISOString(),
    }
    data.invoices.push(copy)
    data.currentId = copy.id
    persist()
    renderAll()
  } else if (t.id === 'btn-delete') {
    if (!window.confirm('この請求書を削除します。元に戻せません。よろしいですか？')) return
    data.invoices = data.invoices.filter((i) => i.id !== inv.id)
    data.currentId = null
    current()
    persist()
    renderAll()
  } else if (t.id === 'btn-print') {
    window.print()
  } else if (t.id === 'btn-export-json') {
    download(dataToJsonBlob(data), backupFileName())
    setStatus('バックアップファイルを保存しました。')
  } else if (t.id === 'btn-import-json') {
    $<HTMLInputElement>('#import-file').click()
  } else if (t.id === 'btn-export-csv') {
    download(buildInvoicesCsvBlob(data.invoices), csvDownloadFileName())
    setStatus('請求書一覧のCSVを保存しました。')
  }
})

$<HTMLInputElement>('#import-file').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const text = await file.text()
    const imported = parseBackupText(text)
    if (!window.confirm(`バックアップ（請求書${imported.invoices.length}件）を読み込みます。現在のデータは置き換えられます。よろしいですか？`)) return
    data = imported
    current()
    persist()
    renderAll()
    setStatus('バックアップを読み込みました。')
  } catch (err) {
    setStatus(err instanceof Error ? err.message : '読み込みに失敗しました。')
  }
})

current()
saveData(data)
renderAll()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 登録に失敗してもオンラインでの利用には影響しない
    })
  })
}
