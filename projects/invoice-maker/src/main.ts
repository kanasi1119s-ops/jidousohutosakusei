import './style.css'
import {
  TAX_RATES, calcTotals, emptyInvoice, emptyItem, escapeHtml, formatYen, isValidRegistrationNumber,
  lineAmount, normalizeRegistrationNumber, parseNumberInput, todayString, validateInvoice, asciiSlug,
  type Invoice, type Rounding, type TaxRate,
} from './invoice'
import { buildInvoicesCsvBlob } from './csv'
import { backupBlob, loadData, parseBackup, saveData, type AppData } from './storage'

const data: AppData = loadData()
let inv: Invoice = emptyInvoice(data.invoices)
const app = document.getElementById('app') as HTMLElement
const e = escapeHtml

function field(label: string, attrs: string, value: string, extra = ''): string {
  return `<label class="field"><span>${label}</span><input ${attrs} value="${e(value)}" ${extra}></label>`
}

function itemRows(): string {
  return inv.items
    .map(
      (it, idx) => `<div class="item" data-item="${e(it.id)}">
  <label class="field item-name"><span>品名 ${idx + 1}</span><input data-item-field="name" value="${e(it.name)}" maxlength="500"></label>
  <label class="field"><span>数量</span><input data-item-field="quantity" inputmode="decimal" value="${e(String(it.quantity))}"></label>
  <label class="field"><span>税抜単価(円)</span><input data-item-field="unitPrice" inputmode="decimal" value="${e(String(it.unitPrice))}"></label>
  <label class="field"><span>税率</span><select data-item-field="taxRate">${TAX_RATES.map(
    (r) => `<option value="${r}"${r === it.taxRate ? ' selected' : ''}>${r === 8 ? '8%（軽減）' : r === 0 ? '0%（非課税等）' : '10%'}</option>`,
  ).join('')}</select></label>
  <button type="button" class="danger small" data-action="remove-item">削除</button>
</div>`,
    )
    .join('')
}

function shell(): void {
  app.innerHTML = `
<header class="top"><h1>請求書メーカー</h1>
<p class="lead">インボイス制度対応の請求書を作ってPDF保存。登録不要・オフライン対応。入力データはこの端末のブラウザ内にだけ保存され、外部には送信されません。</p></header>
<main class="layout">
<section class="panel" aria-labelledby="h-form">
  <h2 id="h-form">1. 請求書を入力</h2>
  <fieldset><legend>発行者（あなた）の情報</legend>
    ${field('氏名または名称', 'data-issuer="name" maxlength="500"', data.issuer.name)}
    ${field('登録番号（T+数字13桁）', 'data-issuer="registrationNumber" maxlength="50" placeholder="T1234567890123"', data.issuer.registrationNumber)}
    <p class="hint" id="reg-hint"></p>
    ${field('住所', 'data-issuer="address" maxlength="1000"', data.issuer.address)}
    ${field('電話番号', 'data-issuer="phone" maxlength="100"', data.issuer.phone)}
    <label class="field"><span>振込先</span><textarea data-issuer="bank" maxlength="1000" rows="2">${e(data.issuer.bank)}</textarea></label>
  </fieldset>
  <fieldset><legend>請求内容</legend>
    ${field('宛名（会社名・氏名）', 'data-inv="customer" maxlength="500"', inv.customer)}
    ${field('請求書番号', 'data-inv="number" maxlength="200"', inv.number)}
    ${field('発行日（取引年月日）', 'data-inv="issueDate" type="date"', inv.issueDate)}
    ${field('支払期限', 'data-inv="dueDate" type="date"', inv.dueDate)}
    <label class="field"><span>消費税の端数処理</span><select data-inv="rounding">
      <option value="floor"${inv.rounding === 'floor' ? ' selected' : ''}>切り捨て</option>
      <option value="round"${inv.rounding === 'round' ? ' selected' : ''}>四捨五入</option>
      <option value="ceil"${inv.rounding === 'ceil' ? ' selected' : ''}>切り上げ</option></select></label>
    <div id="items">${itemRows()}</div>
    <button type="button" data-action="add-item">＋ 明細を追加</button>
    <label class="field"><span>備考</span><textarea data-inv="notes" maxlength="5000" rows="3">${e(inv.notes)}</textarea></label>
  </fieldset>
  <div class="actions">
    <button type="button" class="primary" data-action="save">この請求書を保存</button>
    <button type="button" data-action="new">新しい請求書</button>
    <button type="button" class="primary" data-action="print">印刷 / PDFで保存</button>
  </div>
  <p id="status" class="status" role="status" aria-live="polite"></p>
  <ul id="problems" class="problems"></ul>
</section>
<section class="panel preview-panel" aria-labelledby="h-prev">
  <h2 id="h-prev">2. プレビュー</h2>
  <div id="preview" class="sheet"></div>
</section>
<section class="panel wide" aria-labelledby="h-list">
  <h2 id="h-list">3. 保存した請求書とバックアップ</h2>
  <div id="saved"></div>
  <div class="actions">
    <button type="button" data-action="export-csv">一覧をCSVでダウンロード</button>
    <button type="button" data-action="export-json">バックアップ(JSON)をダウンロード</button>
    <label class="file-btn">バックアップを読み込む<input id="import-file" type="file" accept=".json,application/json"></label>
  </div>
  <p class="hint">データはこのブラウザ内にのみ保存されます。ブラウザのデータ削除や端末の変更で失われるため、定期的にバックアップを保存してください。</p>
</section>
</main>
<footer class="foot"><p>本ツールは請求書作成の補助です。適格請求書としての要件充足・税額の正確性・登録の有効性は、利用者ご自身で国税庁の情報等をご確認ください。税務・法律の助言ではありません。</p></footer>`
  renderAll()
}

function renderPreview(): void {
  const t = calcTotals(inv.items, inv.rounding)
  const i = data.issuer
  const rows = inv.items
    .map((it) => `<tr><td>${e(it.name)}${it.taxRate === 8 ? ' ※' : ''}</td><td class="num">${e(String(it.quantity))}</td><td class="num">${formatYen(it.unitPrice)}</td><td class="num">${it.taxRate}%</td><td class="num">${formatYen(lineAmount(it, inv.rounding))}</td></tr>`)
    .join('')
  const rateRows = t.byRate
    .filter((r) => r.subtotal !== 0 || r.tax !== 0)
    .map((r) => `<tr><td>${r.rate}%対象</td><td class="num">${formatYen(r.subtotal)}</td><td class="num">${formatYen(r.tax)}</td><td class="num">${formatYen(r.total)}</td></tr>`)
    .join('')
  const reg = normalizeRegistrationNumber(i.registrationNumber)
  ;(document.getElementById('preview') as HTMLElement).innerHTML = `
<h3 class="doc-title">請求書</h3>
<div class="doc-head">
  <div class="doc-to"><p class="to-name">${e(inv.customer || '（宛名）')} 御中</p><p>下記のとおりご請求申し上げます。</p></div>
  <div class="doc-meta"><p>請求書番号: ${e(inv.number)}</p><p>発行日: ${e(inv.issueDate)}</p>${inv.dueDate ? `<p>支払期限: ${e(inv.dueDate)}</p>` : ''}</div>
</div>
<div class="doc-from"><p class="from-name">${e(i.name || '（発行者名）')}</p><p>登録番号: ${e(reg || '（未入力）')}</p>${i.address ? `<p>${e(i.address)}</p>` : ''}${i.phone ? `<p>TEL: ${e(i.phone)}</p>` : ''}</div>
<p class="doc-total">ご請求金額（税込）<strong>${formatYen(t.total)}</strong></p>
<table class="doc-table"><thead><tr><th>品名</th><th>数量</th><th>単価(税抜)</th><th>税率</th><th>金額(税抜)</th></tr></thead><tbody>${rows}</tbody></table>
${inv.items.some((x) => x.taxRate === 8) ? '<p class="small-note">※は軽減税率（8%）対象</p>' : ''}
<table class="doc-table"><thead><tr><th>税率区分</th><th>税抜合計</th><th>消費税額</th><th>税込合計</th></tr></thead><tbody>${rateRows}<tr class="sum"><td>合計</td><td class="num">${formatYen(t.subtotal)}</td><td class="num">${formatYen(t.tax)}</td><td class="num">${formatYen(t.total)}</td></tr></tbody></table>
${i.bank ? `<div class="doc-block"><p class="label">お振込先</p><p class="pre">${e(i.bank)}</p></div>` : ''}
${inv.notes ? `<div class="doc-block"><p class="label">備考</p><p class="pre">${e(inv.notes)}</p></div>` : ''}`
  const problems = validateInvoice(inv, data.issuer)
  ;(document.getElementById('problems') as HTMLElement).innerHTML = problems.map((p) => `<li>${e(p.message)}</li>`).join('')
  const hint = document.getElementById('reg-hint') as HTMLElement
  hint.textContent =
    i.registrationNumber === '' ? '' : isValidRegistrationNumber(i.registrationNumber) ? '形式OK（実在確認は国税庁の公表サイトで行ってください）' : '形式が正しくありません（T+数字13桁）'
}

function renderSaved(): void {
  const list = [...data.invoices].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const el = document.getElementById('saved') as HTMLElement
  if (list.length === 0) {
    el.innerHTML = '<p class="hint" id="saved-empty">保存した請求書はまだありません。</p>'
    return
  }
  el.innerHTML = `<table class="list"><thead><tr><th>番号</th><th>発行日</th><th>宛名</th><th>税込合計</th><th></th></tr></thead><tbody>${list
    .map((x) => {
      const t = calcTotals(x.items, x.rounding)
      return `<tr data-id="${e(x.id)}"><td>${e(x.number)}</td><td>${e(x.issueDate)}</td><td>${e(x.customer)}</td><td class="num">${formatYen(t.total)}</td><td class="row-actions"><button type="button" class="small" data-action="load">開く</button><button type="button" class="small" data-action="copy">複製</button><button type="button" class="small danger" data-action="delete">削除</button></td></tr>`
    })
    .join('')}</tbody></table>`
}

function renderAll(): void {
  renderPreview()
  renderSaved()
}

function status(msg: string): void {
  const s = document.getElementById('status')
  if (s) s.textContent = msg
}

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

function persist(): boolean {
  const ok = saveData(data)
  if (!ok) status('保存に失敗しました（ブラウザの保存領域が使えません）。バックアップのダウンロードをおすすめします。')
  return ok
}

function saveCurrent(): void {
  inv.updatedAt = new Date().toISOString()
  const idx = data.invoices.findIndex((x) => x.id === inv.id)
  const copy: Invoice = JSON.parse(JSON.stringify(inv))
  if (idx >= 0) data.invoices[idx] = copy
  else data.invoices.push(copy)
  if (persist()) status('保存しました')
  renderSaved()
}

app.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement
  if (t.dataset.issuer) {
    ;(data.issuer as unknown as Record<string, string>)[t.dataset.issuer] = t.value
    persist()
  } else if (t.dataset.inv) {
    ;(inv as unknown as Record<string, string>)[t.dataset.inv] = t.value
  } else if (t.dataset.itemField) {
    const id = (t.closest('[data-item]') as HTMLElement).dataset.item
    const it = inv.items.find((x) => x.id === id)
    if (!it) return
    const f = t.dataset.itemField
    if (f === 'name') it.name = t.value
    else if (f === 'quantity' || f === 'unitPrice') {
      const n = parseNumberInput(t.value)
      it[f] = Number.isNaN(n) ? 0 : n
    } else if (f === 'taxRate') it.taxRate = Number(t.value) as TaxRate
  } else return
  renderPreview()
})

app.addEventListener('click', (ev) => {
  const btn = (ev.target as HTMLElement).closest('button[data-action]') as HTMLButtonElement | null
  if (!btn) return
  const action = btn.dataset.action
  const rowId = (btn.closest('[data-id]') as HTMLElement | null)?.dataset.id
  switch (action) {
    case 'add-item':
      inv.items.push(emptyItem())
      ;(document.getElementById('items') as HTMLElement).innerHTML = itemRows()
      renderPreview()
      break
    case 'remove-item': {
      const id = (btn.closest('[data-item]') as HTMLElement).dataset.item
      inv.items = inv.items.filter((x) => x.id !== id)
      ;(document.getElementById('items') as HTMLElement).innerHTML = itemRows()
      renderPreview()
      break
    }
    case 'save':
      saveCurrent()
      break
    case 'new':
      inv = emptyInvoice(data.invoices)
      shell()
      status('新しい請求書を作成しました')
      break
    case 'print': {
      const prev = document.title
      document.title = 'invoice-' + asciiSlug(inv.number)
      window.print()
      document.title = prev
      break
    }
    case 'load': {
      const found = data.invoices.find((x) => x.id === rowId)
      if (found) {
        inv = JSON.parse(JSON.stringify(found))
        shell()
        status('読み込みました')
      }
      break
    }
    case 'copy': {
      const found = data.invoices.find((x) => x.id === rowId)
      if (found) {
        const c = emptyInvoice(data.invoices)
        inv = { ...JSON.parse(JSON.stringify(found)), id: c.id, number: c.number, issueDate: todayString(), updatedAt: c.updatedAt }
        shell()
        status('複製しました（未保存）')
      }
      break
    }
    case 'delete':
      if (window.confirm('この請求書を削除します。よろしいですか？')) {
        data.invoices = data.invoices.filter((x) => x.id !== rowId)
        persist()
        renderSaved()
        status('削除しました')
      }
      break
    case 'export-csv':
      download(buildInvoicesCsvBlob(data.invoices), `invoices-${todayString()}.csv`)
      break
    case 'export-json':
      download(backupBlob(data), `invoice-maker-backup-${todayString()}.json`)
      break
  }
})

app.addEventListener('change', async (ev) => {
  const t = ev.target as HTMLInputElement
  if (t.id !== 'import-file' || !t.files || t.files.length === 0) return
  const text = await t.files[0].text()
  t.value = ''
  const r = parseBackup(text)
  if (!r.ok) {
    status('読み込み失敗: ' + r.error)
    return
  }
  if (!window.confirm('現在のデータをバックアップの内容で置き換えます。よろしいですか？')) return
  data.issuer = r.data.issuer
  data.invoices = r.data.invoices
  persist()
  inv = emptyInvoice(data.invoices)
  shell()
  status(`読み込みました（請求書 ${data.invoices.length} 件）`)
})

shell()

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}

export type { Rounding }
