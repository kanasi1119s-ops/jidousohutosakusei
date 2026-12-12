import './style.css'
import { simulate, validateInput, type SimInput, type SimResult } from './calc'
import { parseNumber } from './parse'
import { SOURCE_NOTE, AS_OF } from './limits'
import { loadInput, saveInput, jsonBlob, parseJsonText, FIELDS } from './storage'
import { buildCsvBlob, csvFileName } from './csv'

const DEFAULT_INPUT: SimInput = {
  initialYen: 0,
  monthlyTsumitateYen: 30000,
  monthlyGrowthYen: 0,
  years: 20,
  annualReturnPct: 3,
}

const LABELS: Record<keyof SimInput, string> = {
  initialYen: '初期投資額（円・成長投資枠として扱います）',
  monthlyTsumitateYen: 'つみたて投資枠の毎月積立額（円）',
  monthlyGrowthYen: '成長投資枠の毎月積立額（円）',
  years: '運用年数（1〜60）',
  annualReturnPct: '想定年利（%・手数料控除後の目安）',
}

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

app.innerHTML = `
  <h1>NISA積立シミュレーター</h1>
  <p class="subtitle">毎月の積立額・年数・想定利回りから、NISA枠内での将来評価額と非課税メリットを試算します。</p>
  <div>
    <span class="privacy-badge">登録不要</span>
    <span class="privacy-badge">入力データは外部送信されません</span>
    <span class="privacy-badge">オフラインでも利用可能</span>
  </div>
  <form id="sim-form" novalidate>
    ${FIELDS.map(
      (k) => `<div class="field"><label for="${k}">${LABELS[k]}</label>
      <input type="text" inputmode="decimal" id="${k}" name="${k}" autocomplete="off" /></div>`,
    ).join('')}
    <div class="errors" id="errors" role="alert"></div>
    <div class="actions">
      <button type="submit">試算する</button>
      <button type="button" class="secondary" id="export-json">設定をエクスポート(JSON)</button>
      <button type="button" class="secondary" id="import-json">設定をインポート(JSON)</button>
      <input type="file" id="import-file" accept="application/json" class="hidden" />
      <button type="button" class="secondary" id="export-csv">結果をCSVでダウンロード</button>
    </div>
  </form>
  <div class="summary hidden" id="summary">
    <h2>試算結果</h2>
    <p id="final"></p>
    <p id="saved"></p>
    <p class="warn" id="warn" role="status"></p>
    <table>
      <thead><tr><th>年目</th><th>元本</th><th>評価額</th><th>運用益</th><th></th></tr></thead>
      <tbody id="result-body"></tbody>
    </table>
  </div>
  <div class="disclaimer">
    <strong>免責事項:</strong>
    本ツールは一定の想定利回りが毎年続くと仮定した一般的な試算であり、将来の運用成果を保証・予測するものではなく、
    特定の金融商品の勧誘や投資助言ではありません。実際の運用では元本割れが生じることがあります。
    初期投資額は成長投資枠の1年目に投資するものとして扱い、売却・再投資・分配金・手数料・インフレは考慮していません。
    ${SOURCE_NOTE}
    重要な判断の前には、金融庁の公表情報や金融機関・ファイナンシャルプランナー等の専門家にご確認ください。
  </div>
  <footer>入力データはこの端末のブラウザ内にのみ保存されます（サーバーへの送信は行いません）。基準日: ${AS_OF}</footer>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const form = $<HTMLFormElement>('sim-form')
const errorsEl = $<HTMLDivElement>('errors')
const summaryEl = $<HTMLDivElement>('summary')
let last: SimResult | null = null

const yen = (v: number) => Math.round(v).toLocaleString('ja-JP') + '円'
const field = (k: string) => form.elements.namedItem(k) as HTMLInputElement

function read(): SimInput {
  return Object.fromEntries(FIELDS.map((k) => [k, parseNumber(field(k).value)])) as unknown as SimInput
}
function fill(i: SimInput): void {
  for (const k of FIELDS) field(k).value = String(i[k])
}

function cell(tr: HTMLTableRowElement, text: string, cls?: string): HTMLTableCellElement {
  const td = tr.insertCell()
  td.textContent = text
  if (cls) td.className = cls
  return td
}

function render(input: SimInput): void {
  const errors = validateInput(input)
  errorsEl.textContent = errors.join(' ')
  if (errors.length > 0) {
    summaryEl.classList.add('hidden')
    last = null
    return
  }
  const r = simulate(input)
  last = r
  summaryEl.classList.remove('hidden')
  $('final').textContent =
    `${input.years}年後の評価額の目安: ${yen(r.finalValueYen)}（元本 ${yen(r.finalPrincipalYen)} ／ 運用益 ${yen(r.finalGainYen)}）`
  $('saved').textContent = `課税口座で運用した場合に運用益へかかる税額の目安（約20.315%）: ${yen(r.taxSavedYen)}（NISAでは非課税）`
  $('warn').textContent = r.warnings.join(' ') + (r.excludedYen > 0 ? `（除外額: ${yen(r.excludedYen)}）` : '')
  const body = $<HTMLTableSectionElement>('result-body')
  body.replaceChildren()
  const max = Math.max(...r.rows.map((x) => x.valueYen), 1)
  for (const x of r.rows) {
    const tr = body.insertRow()
    cell(tr, String(x.year), 'num')
    cell(tr, yen(x.principalYen), 'num')
    cell(tr, yen(x.valueYen), 'num')
    cell(tr, yen(x.gainYen), 'num')
    const bar = document.createElement('span')
    bar.className = 'bar'
    bar.style.width = `${Math.max(1, Math.round((Math.max(x.valueYen, 0) / max) * 80))}px`
    tr.insertCell().appendChild(bar)
  }
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

form.addEventListener('submit', (e) => {
  e.preventDefault()
  const input = read()
  if (validateInput(input).length === 0) saveInput(input)
  render(input)
})
$('export-json').addEventListener('click', () => {
  const input = read()
  if (validateInput(input).length > 0) return render(input)
  download(jsonBlob(input), 'nisa-settings.json')
})
$('import-json').addEventListener('click', () => $<HTMLInputElement>('import-file').click())
$<HTMLInputElement>('import-file').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  try {
    const input = parseJsonText(await f.text())
    fill(input)
    saveInput(input)
    render(input)
  } catch (err) {
    errorsEl.textContent = err instanceof Error ? err.message : 'インポートに失敗しました。'
  }
  ;(e.target as HTMLInputElement).value = ''
})
$('export-csv').addEventListener('click', () => {
  if (!last) {
    errorsEl.textContent = '先に試算を実行してください。'
    return
  }
  download(buildCsvBlob(last), csvFileName())
})

const initial = loadInput() ?? DEFAULT_INPUT
fill(initial)
render(initial)

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
