import './style.css'
import { compare, validateInput, type CompareResult, type TaxInput } from './calc'
import { AS_OF, PERIODS, SIMPLIFIED_CATEGORIES, SOURCE_NOTE } from './rules'
import { parseYen, formatYen, formatPayable } from './numparse'
import { loadInput, saveInput, inputToJsonBlob, parseInputFromJsonText } from './storage'
import { buildCompareCsvBlob, csvDownloadFileName } from './csv'

const DEFAULT_INPUT: TaxInput = {
  period: 'ind-2027',
  fromExempt: true,
  baseSalesYen: 5_000_000,
  sales10Yen: 8_800_000,
  sales8Yen: 0,
  purchases10Yen: 2_200_000,
  purchases8Yen: 0,
  simplifiedCategory: 5,
}

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

const periodOptions = PERIODS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('')
const categoryOptions = SIMPLIFIED_CATEGORIES.map(
  (c) => `<option value="${c.id}">${c.label}（みなし仕入率${c.deemedPercent}%）</option>`,
).join('')

app.innerHTML = `
  <h1>消費税 納付額比較</h1>
  <p class="subtitle">本則課税・簡易課税・2割特例・3割特例の納付額を並べて比較します。</p>
  <div>
    <span class="privacy-badge">登録不要</span>
    <span class="privacy-badge">入力データは外部送信されません</span>
    <span class="privacy-badge">オフラインでも利用可能</span>
  </div>
  <form id="tax-form" novalidate>
    <div class="field">
      <label for="period">課税期間</label>
      <select id="period" name="period">${periodOptions}</select>
    </div>
    <div class="field check">
      <input type="checkbox" id="fromExempt" name="fromExempt" />
      <label for="fromExempt">免税事業者からインボイス発行事業者（課税事業者）になった</label>
    </div>
    <div class="field">
      <label for="baseSalesYen">基準期間の課税売上高（税抜・円）</label>
      <input type="text" inputmode="numeric" id="baseSalesYen" name="baseSalesYen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="sales10Yen">課税売上（税込・円）標準税率10%</label>
      <input type="text" inputmode="numeric" id="sales10Yen" name="sales10Yen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="sales8Yen">課税売上（税込・円）軽減税率8%</label>
      <input type="text" inputmode="numeric" id="sales8Yen" name="sales8Yen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="purchases10Yen">課税仕入（税込・円）標準税率10%</label>
      <input type="text" inputmode="numeric" id="purchases10Yen" name="purchases10Yen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="purchases8Yen">課税仕入（税込・円）軽減税率8%</label>
      <input type="text" inputmode="numeric" id="purchases8Yen" name="purchases8Yen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="simplifiedCategory">簡易課税の事業区分</label>
      <select id="simplifiedCategory" name="simplifiedCategory">${categoryOptions}</select>
    </div>
    <div class="errors" id="errors" role="alert"></div>
    <div class="actions">
      <button type="submit">比較する</button>
      <button type="button" class="secondary" id="export-json">設定をエクスポート(JSON)</button>
      <button type="button" class="secondary" id="import-json">設定をインポート(JSON)</button>
      <input type="file" id="import-file" accept="application/json,.json" class="hidden" />
      <button type="button" class="secondary" id="export-csv">結果をCSVでダウンロード</button>
    </div>
  </form>
  <div class="summary hidden" id="summary">
    <h2>比較結果</h2>
    <p id="headline"></p>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>方式</th>
            <th>適用可否</th>
            <th>国税</th>
            <th>地方消費税</th>
            <th>納付額合計</th>
          </tr>
        </thead>
        <tbody id="result-body"></tbody>
      </table>
    </div>
    <ul id="notes" class="notes"></ul>
  </div>
  <div class="disclaimer">
    <strong>免責事項:</strong>
    本ツールは消費税の納付額を簡易に比較する一般的な試算であり、税務上の助言に代わるものではありません。
    実際の納付額は、取引の内容・仕入の区分・端数処理・各種届出の有無などにより異なります。
    ${SOURCE_NOTE}
    重要な判断の前には、国税庁の最新の公表情報、または税理士にご確認ください。
  </div>
  <footer>入力データはこの端末のブラウザ内にのみ保存されます（サーバーへの送信は行いません）。制度設定の基準日: ${AS_OF}</footer>
`

const form = document.getElementById('tax-form') as HTMLFormElement
const errorsEl = document.getElementById('errors') as HTMLDivElement
const summaryEl = document.getElementById('summary') as HTMLDivElement
const headlineEl = document.getElementById('headline') as HTMLParagraphElement
const resultBody = document.getElementById('result-body') as HTMLTableSectionElement
const notesEl = document.getElementById('notes') as HTMLUListElement
const importFile = document.getElementById('import-file') as HTMLInputElement

let lastResult: CompareResult | null = null

function el<T extends HTMLElement>(name: string): T {
  return form.elements.namedItem(name) as unknown as T
}

function readFormInput(): TaxInput {
  return {
    period: el<HTMLSelectElement>('period').value as TaxInput['period'],
    fromExempt: el<HTMLInputElement>('fromExempt').checked,
    baseSalesYen: parseYen(el<HTMLInputElement>('baseSalesYen').value),
    sales10Yen: parseYen(el<HTMLInputElement>('sales10Yen').value),
    sales8Yen: parseYen(el<HTMLInputElement>('sales8Yen').value),
    purchases10Yen: parseYen(el<HTMLInputElement>('purchases10Yen').value),
    purchases8Yen: parseYen(el<HTMLInputElement>('purchases8Yen').value),
    simplifiedCategory: Number(el<HTMLSelectElement>('simplifiedCategory').value) as TaxInput['simplifiedCategory'],
  }
}

function fillForm(input: TaxInput): void {
  el<HTMLSelectElement>('period').value = input.period
  el<HTMLInputElement>('fromExempt').checked = input.fromExempt
  el<HTMLInputElement>('baseSalesYen').value = String(input.baseSalesYen)
  el<HTMLInputElement>('sales10Yen').value = String(input.sales10Yen)
  el<HTMLInputElement>('sales8Yen').value = String(input.sales8Yen)
  el<HTMLInputElement>('purchases10Yen').value = String(input.purchases10Yen)
  el<HTMLInputElement>('purchases8Yen').value = String(input.purchases8Yen)
  el<HTMLSelectElement>('simplifiedCategory').value = String(input.simplifiedCategory)
}

function td(text: string, className?: string): HTMLTableCellElement {
  const cell = document.createElement('td')
  cell.textContent = text
  if (className) cell.className = className
  return cell
}

function renderResult(input: TaxInput): void {
  const errors = validateInput(input)
  errorsEl.textContent = errors.join(' ')
  if (errors.length > 0) {
    summaryEl.style.display = 'none'
    lastResult = null
    return
  }

  const result = compare(input)
  lastResult = result
  const cheapest = result.methods.find((m) => m.id === result.cheapestId)!
  const standard = result.methods.find((m) => m.id === 'standard')!
  const diff = standard.totalYen - cheapest.totalYen
  headlineEl.textContent =
    cheapest.id === 'standard'
      ? `適用可能な方式の中では「本則課税」の納付額（${formatPayable(cheapest.totalYen)}）が最も小さい試算です。`
      : `適用可能な方式の中では「${cheapest.label}」が最小の試算です（${formatPayable(cheapest.totalYen)}。本則課税との差 ${formatYen(diff)}）。`

  resultBody.textContent = ''
  notesEl.textContent = ''
  for (const m of result.methods) {
    const tr = document.createElement('tr')
    tr.dataset.method = m.id
    if (m.id === result.cheapestId) tr.className = 'cheapest'
    else if (!m.eligible) tr.className = 'ineligible'
    const name = td(m.label + (m.id === result.cheapestId ? '（最小）' : ''))
    tr.append(
      name,
      td(m.eligible ? '適用可' : '適用不可', m.eligible ? 'status-ok' : 'status-ng'),
      td(formatPayable(m.nationalYen)),
      td(formatPayable(m.localYen)),
      td(formatPayable(m.totalYen)),
    )
    resultBody.append(tr)
    for (const note of m.notes) {
      const li = document.createElement('li')
      li.textContent = `${m.label}: ${note}`
      notesEl.append(li)
    }
  }

  summaryEl.style.display = 'block'
  saveInput(input)
}

function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

form.addEventListener('submit', (e) => {
  e.preventDefault()
  renderResult(readFormInput())
})

document.getElementById('export-json')!.addEventListener('click', () => {
  const input = readFormInput()
  const errors = validateInput(input)
  if (errors.length > 0) {
    errorsEl.textContent = errors.join(' ')
    return
  }
  download(inputToJsonBlob(input), 'consumption-tax-compare-settings.json')
})

document.getElementById('import-json')!.addEventListener('click', () => importFile.click())

importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0]
  if (!file) return
  try {
    const input = parseInputFromJsonText(await file.text())
    fillForm(input)
    renderResult(input)
  } catch (err) {
    errorsEl.textContent = err instanceof Error ? err.message : 'インポートに失敗しました。'
  } finally {
    importFile.value = ''
  }
})

document.getElementById('export-csv')!.addEventListener('click', () => {
  if (!lastResult) {
    errorsEl.textContent = '先に「比較する」を押して結果を表示してください。'
    return
  }
  download(buildCompareCsvBlob(lastResult), csvDownloadFileName())
})

fillForm(loadInput() ?? DEFAULT_INPUT)
renderResult(readFormInput())

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 登録に失敗しても通常利用は継続できる
    })
  })
}
