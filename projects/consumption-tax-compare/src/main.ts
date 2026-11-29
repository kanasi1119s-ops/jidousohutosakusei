import './style.css'
import {
  compare,
  daysUntilKaniDeadline,
  parseAmount,
  validateInput,
  type CompareResult,
  type TaxInput,
} from './calc'
import { AS_OF, CATEGORY_LABELS, SOURCE_NOTE, YEAR_OPTIONS, type Category, type Rate } from './thresholds'
import { inputToJsonBlob, loadInput, parseInputFromJsonText, saveInput } from './storage'
import { buildResultsCsvBlob, csvDownloadFileName } from './csv'

const DEFAULT_INPUT: TaxInput = {
  year: 2027,
  sales: [{ category: 5, rate: 10, amountYen: 5_500_000 }],
  purchase10Yen: 1_100_000,
  purchase8Yen: 0,
  baseTaxableSalesYen: 4_000_000,
  becameTaxableByInvoice: true,
}

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

const catOptions = (Object.keys(CATEGORY_LABELS) as unknown as Category[])
  .map((c) => `<option value="${c}">${CATEGORY_LABELS[c]}</option>`)
  .join('')

app.innerHTML = `
  <h1>消費税 申告方式かんたん比較</h1>
  <p class="subtitle">個人事業主向け。本則課税・簡易課税・2割特例・3割特例のうち、どれが納付額を抑えられるかを比べます。</p>
  <div>
    <span class="privacy-badge">登録不要</span>
    <span class="privacy-badge">入力データは外部送信されません</span>
    <span class="privacy-badge">オフラインでも利用可能</span>
  </div>
  <div class="notice" id="deadline" role="status"></div>
  <form id="sim-form" novalidate>
    <div class="field">
      <label for="year">申告する年分</label>
      <select id="year" name="year">${YEAR_OPTIONS.map((y) => `<option value="${y}">${y}年分（令和${y - 2018}年分）</option>`).join('')}</select>
    </div>
    <fieldset>
      <legend>売上（税込・円）</legend>
      <div id="sales-rows"></div>
      <button type="button" class="secondary" id="add-sales">売上行を追加</button>
    </fieldset>
    <div class="field">
      <label for="purchase10Yen">課税仕入（税込・標準税率10%）の年間合計（円）</label>
      <input type="text" inputmode="numeric" id="purchase10Yen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="purchase8Yen">課税仕入（税込・軽減税率8%）の年間合計（円）</label>
      <input type="text" inputmode="numeric" id="purchase8Yen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="baseTaxableSalesYen">基準期間（前々年）の課税売上高（税抜・円）</label>
      <input type="text" inputmode="numeric" id="baseTaxableSalesYen" autocomplete="off" />
    </div>
    <div class="field check">
      <input type="checkbox" id="becameTaxableByInvoice" />
      <label for="becameTaxableByInvoice">免税事業者でしたが、インボイス登録を機に課税事業者になりました</label>
    </div>
    <div class="errors" id="errors" role="alert"></div>
    <div class="actions">
      <button type="submit">比較する</button>
      <button type="button" class="secondary" id="export-json">設定をエクスポート(JSON)</button>
      <button type="button" class="secondary" id="import-json">設定をインポート(JSON)</button>
      <input type="file" id="import-file" accept="application/json" class="hidden" />
      <button type="button" class="secondary" id="export-csv">結果をCSVでダウンロード</button>
    </div>
  </form>
  <div class="summary hidden" id="summary">
    <h2>比較結果</h2>
    <p id="recommend"></p>
    <table>
      <thead><tr><th>方式</th><th>納付(還付)額</th><th>内訳</th><th>備考</th></tr></thead>
      <tbody id="result-body"></tbody>
    </table>
  </div>
  <div class="disclaimer">
    <strong>免責事項:</strong>
    本ツールは一般的な概算を行うものであり、税務上の助言に代わるものではありません。
    端数処理・事業区分の判定・75%ルール・免税事業者等からの仕入の経過措置・売上の返品や貸倒れ・
    課税売上割合が95%未満の場合の按分などは反映していません。
    ${SOURCE_NOTE}
    申告・届出の前に、国税庁の最新の公表情報、または税理士にご確認ください。
  </div>
  <footer>入力データはこの端末のブラウザ内にのみ保存されます（サーバーへの送信は行いません）。基準日: ${AS_OF}</footer>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const form = $<HTMLFormElement>('sim-form')
const errorsEl = $<HTMLDivElement>('errors')
const summaryEl = $<HTMLDivElement>('summary')
const salesRows = $<HTMLDivElement>('sales-rows')
let lastResult: CompareResult | null = null
let lastYear = DEFAULT_INPUT.year

const yen = (n: number) => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toLocaleString('ja-JP') + '円'

function addSalesRow(category: Category = 5, rate: Rate = 10, amount = ''): void {
  const row = document.createElement('div')
  row.className = 'sales-row'
  row.innerHTML = `
    <select class="s-cat" aria-label="事業区分">${catOptions}</select>
    <select class="s-rate" aria-label="税率"><option value="10">10%</option><option value="8">8%（軽減）</option></select>
    <input type="text" inputmode="numeric" class="s-amount" aria-label="売上金額（税込）" autocomplete="off" />
    <button type="button" class="secondary s-del" aria-label="この行を削除">削除</button>`
  ;(row.querySelector('.s-cat') as HTMLSelectElement).value = String(category)
  ;(row.querySelector('.s-rate') as HTMLSelectElement).value = String(rate)
  ;(row.querySelector('.s-amount') as HTMLInputElement).value = amount
  row.querySelector('.s-del')!.addEventListener('click', () => {
    if (salesRows.children.length > 1) row.remove()
  })
  salesRows.appendChild(row)
}

function readFormInput(): TaxInput {
  const val = (id: string) => parseAmount($<HTMLInputElement>(id).value)
  return {
    year: Number($<HTMLSelectElement>('year').value),
    sales: Array.from(salesRows.children).map((r) => ({
      category: Number((r.querySelector('.s-cat') as HTMLSelectElement).value) as Category,
      rate: Number((r.querySelector('.s-rate') as HTMLSelectElement).value) as Rate,
      amountYen: parseAmount((r.querySelector('.s-amount') as HTMLInputElement).value),
    })),
    purchase10Yen: val('purchase10Yen'),
    purchase8Yen: val('purchase8Yen'),
    baseTaxableSalesYen: val('baseTaxableSalesYen'),
    becameTaxableByInvoice: $<HTMLInputElement>('becameTaxableByInvoice').checked,
  }
}

function fillForm(i: TaxInput): void {
  $<HTMLSelectElement>('year').value = String(i.year)
  salesRows.innerHTML = ''
  const rows = i.sales.length > 0 ? i.sales : DEFAULT_INPUT.sales
  rows.forEach((s) => addSalesRow(s.category, s.rate, String(s.amountYen)))
  $<HTMLInputElement>('purchase10Yen').value = String(i.purchase10Yen)
  $<HTMLInputElement>('purchase8Yen').value = String(i.purchase8Yen)
  $<HTMLInputElement>('baseTaxableSalesYen').value = String(i.baseTaxableSalesYen)
  $<HTMLInputElement>('becameTaxableByInvoice').checked = i.becameTaxableByInvoice
}

function renderDeadline(): void {
  const days = daysUntilKaniDeadline(2027, new Date())
  const el = $<HTMLDivElement>('deadline')
  if (days >= 0) {
    el.textContent = `2027年分から簡易課税を選ぶ場合の届出期限は2026年12月31日です（本日から残り${days}日）。期限を過ぎると2027年分には選択できません。`
  } else {
    el.textContent = '簡易課税は、適用を受けたい年の前年12月31日までに届出が必要です。'
  }
}

function render(input: TaxInput): void {
  const errors = validateInput(input)
  errorsEl.textContent = errors.join(' ')
  if (errors.length > 0) {
    summaryEl.style.display = 'none'
    lastResult = null
    return
  }
  const result = compare(input)
  lastResult = result
  lastYear = input.year
  const rec = result.methods.find((m) => m.id === result.recommended)!
  const honsoku = result.methods.find((m) => m.id === 'honsoku')!
  $('recommend').textContent =
    `${input.year}年分で、選べる方式のうち納付額が最も小さいのは「${rec.label}」（${yen(rec.totalYen)}）です。` +
    (rec.id !== 'honsoku' ? `本則課税との差は${yen(honsoku.totalYen - rec.totalYen)}です。` : '')
  $('result-body').innerHTML = result.methods
    .map((m) => {
      const cls = m.eligible ? (m.id === result.recommended ? 'rec' : '') : 'na'
      const amount = m.eligible ? yen(m.totalYen) : '対象外'
      const detail = m.eligible ? `国税 ${yen(m.nationalYen)} ＋ 地方 ${yen(m.localYen)}` : '-'
      return `<tr class="${cls}"><td>${m.id === result.recommended ? '★ ' : ''}${m.label}</td><td>${amount}</td><td>${detail}</td><td><small>${m.reason}</small></td></tr>`
    })
    .join('')
  summaryEl.style.display = 'block'
  saveInput(input)
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

form.addEventListener('submit', (e) => {
  e.preventDefault()
  render(readFormInput())
})
$('add-sales').addEventListener('click', () => addSalesRow())
$('export-json').addEventListener('click', () => {
  download(inputToJsonBlob(readFormInput()), 'consumption-tax-compare-settings.json')
})
const importFile = $<HTMLInputElement>('import-file')
$('import-json').addEventListener('click', () => importFile.click())
importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0]
  if (!file) return
  try {
    const input = parseInputFromJsonText(await file.text())
    fillForm(input)
    render(input)
  } catch (err) {
    errorsEl.textContent = err instanceof Error ? err.message : 'インポートに失敗しました。'
  } finally {
    importFile.value = ''
  }
})
$('export-csv').addEventListener('click', () => {
  if (!lastResult) {
    errorsEl.textContent = '先に「比較する」を押して結果を表示してください。'
    return
  }
  download(buildResultsCsvBlob(lastResult, lastYear), csvDownloadFileName())
})

renderDeadline()
const initial = loadInput() ?? DEFAULT_INPUT
fillForm(initial)
render(initial)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
