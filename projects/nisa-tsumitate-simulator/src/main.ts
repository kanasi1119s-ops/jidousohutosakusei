import './style.css'
import {
  simulate,
  validateInput,
  requiredMonthly,
  parseJpNumber,
  NISA_ANNUAL_LIMIT_YEN,
  NISA_LIFETIME_LIMIT_YEN,
  type SimInput,
  type SimResult,
} from './calc'
import { loadInput, saveInput, inputToJsonBlob, parseInputFromJsonText } from './storage'
import { buildCsvBlob, csvFileName } from './csv'

const AS_OF = '2026-12-04'
const DEFAULT_INPUT: SimInput = { monthlyYen: 30000, initialYen: 0, annualRatePct: 3, years: 20 }

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string> = {},
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v)
  if (text !== undefined) e.textContent = text
  return e
}

function field(id: string, label: string, attrs: Record<string, string>): HTMLDivElement {
  const d = el('div', { class: 'field' })
  d.append(el('label', { for: id }, label), el('input', { id, name: id, type: 'text', inputmode: 'decimal', autocomplete: 'off', ...attrs }))
  return d
}

app.append(el('h1', {}, '新NISA積立シミュレーター'))
app.append(el('p', { class: 'subtitle' }, '毎月の積立額・想定年利・年数から、将来の評価額とNISA枠の使い方を試算します。'))
const badges = el('div')
for (const t of ['登録不要', '入力データは外部送信されません', 'オフラインでも利用可能']) {
  badges.append(el('span', { class: 'privacy-badge' }, t))
}
app.append(badges)

const form = el('form', { id: 'sim-form', novalidate: '' })
form.append(
  field('monthlyYen', '毎月の積立額（円）', {}),
  field('initialYen', '初期投資額（円・0でも可）', {}),
  field('annualRatePct', '想定年利（%・実効）', {}),
  field('years', '運用年数（1〜60）', {}),
)
const errorsEl = el('div', { class: 'errors', id: 'errors', role: 'alert' })
const actions = el('div', { class: 'actions' })
actions.append(
  el('button', { type: 'submit' }, '試算する'),
  el('button', { type: 'button', class: 'secondary', id: 'export-json' }, '設定をエクスポート(JSON)'),
  el('button', { type: 'button', class: 'secondary', id: 'import-json' }, '設定をインポート(JSON)'),
  el('input', { type: 'file', id: 'import-file', accept: 'application/json', class: 'hidden' }),
  el('button', { type: 'button', class: 'secondary', id: 'export-csv' }, '結果をCSVでダウンロード'),
)
form.append(errorsEl, actions)
app.append(form)

const summary = el('div', { class: 'summary hidden', id: 'summary' })
summary.append(el('h2', {}, '試算結果'))
const headline = el('p', { id: 'headline' })
const limitsEl = el('ul', { id: 'limits' })
const taxEl = el('p', { id: 'tax-note' })
const chartWrap = el('div', { id: 'chart', class: 'chart' })
const table = el('table')
const thead = el('thead')
const hr = el('tr')
for (const h of ['年数', '累計元本', '年末評価額', '運用益']) hr.append(el('th', {}, h))
thead.append(hr)
const tbody = el('tbody', { id: 'result-body' })
table.append(thead, tbody)
summary.append(headline, limitsEl, taxEl, chartWrap, table)
app.append(summary)

const rev = el('div', { class: 'summary', id: 'reverse' })
rev.append(el('h2', {}, '目標から逆算'))
const revField = field('targetYen', '目標の評価額（円）', {})
const revOut = el('p', { id: 'reverse-out' })
rev.append(revField, el('button', { type: 'button', id: 'reverse-btn', class: 'secondary' }, '必要な毎月積立額を計算'), revOut)
app.append(rev)

const disc = el('div', { class: 'disclaimer' })
disc.append(
  el('strong', {}, '免責事項: '),
  document.createTextNode(
    '本ツールは一般的な試算を行うものであり、投資・税務の助言や将来の運用成果の保証ではありません。想定年利は仮定であり、実際の運用成績は変動し元本を下回ることがあります。' +
      `NISA制度の枠（年間${NISA_ANNUAL_LIMIT_YEN.toLocaleString('ja-JP')}円・生涯${NISA_LIFETIME_LIMIT_YEN.toLocaleString('ja-JP')}円）・課税口座の税率(20.315%)は金融庁・国税庁の公表情報に基づく目安で、基準日は${AS_OF}です。` +
      '手数料・信託報酬・為替・インフレは考慮していません。制度は改正される可能性があるため、金融庁NISA特設ウェブサイトや金融機関の最新情報、必要に応じて専門家にご確認ください。',
  ),
)
app.append(disc, el('footer', {}, `入力データはこの端末のブラウザ内にのみ保存されます（サーバーへの送信は行いません）。基準日: ${AS_OF}`))

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const yen = (v: number) => Math.round(v).toLocaleString('ja-JP') + '円'
let last: SimResult | null = null

function readInput(): SimInput {
  const v = (id: string) => parseJpNumber($<HTMLInputElement>(id).value)
  return { monthlyYen: v('monthlyYen'), initialYen: v('initialYen'), annualRatePct: v('annualRatePct'), years: v('years') }
}
function fill(i: SimInput): void {
  $<HTMLInputElement>('monthlyYen').value = String(i.monthlyYen)
  $<HTMLInputElement>('initialYen').value = String(i.initialYen)
  $<HTMLInputElement>('annualRatePct').value = String(i.annualRatePct)
  $<HTMLInputElement>('years').value = String(i.years)
}

function drawChart(r: SimResult): void {
  const W = 600, H = 220, P = 8
  const max = Math.max(...r.rows.map((x) => x.valueYen), 1)
  const n = r.rows.length
  const x = (idx: number) => P + (n === 1 ? 0 : (idx * (W - 2 * P)) / (n - 1))
  const y = (v: number) => H - P - (Math.max(v, 0) / max) * (H - 2 * P)
  const pts = (f: (row: SimResult['rows'][number]) => number) => r.rows.map((row, i) => `${x(i).toFixed(1)},${y(f(row)).toFixed(1)}`).join(' ')
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', '評価額と元本の推移グラフ')
  for (const [f, color] of [[(row: SimResult['rows'][number]) => row.principalYen, '#888'], [(row: SimResult['rows'][number]) => row.valueYen, '#1f6f5c']] as const) {
    const pl = document.createElementNS(NS, 'polyline')
    pl.setAttribute('points', pts(f))
    pl.setAttribute('fill', 'none')
    pl.setAttribute('stroke', color)
    pl.setAttribute('stroke-width', '2.5')
    svg.append(pl)
  }
  chartWrap.replaceChildren(svg, el('p', { class: 'legend' }, '緑: 評価額 / 灰: 累計元本'))
}

function render(input: SimInput): void {
  const errs = validateInput(input)
  errorsEl.textContent = errs.join(' ')
  if (errs.length > 0) {
    summary.classList.add('hidden')
    last = null
    return
  }
  const r = simulate(input)
  last = r
  headline.textContent = `${input.years}年後の評価額: ${yen(r.valueYen)}（元本 ${yen(r.principalYen)} / 運用益 ${yen(r.gainYen)}）`
  const items: string[] = []
  items.push(`初年度の年間投資額: ${yen(r.annualContributionYen)}（年間枠 ${yen(NISA_ANNUAL_LIMIT_YEN)}）${r.exceedsAnnualLimit ? ' → 年間枠を超えています' : ' → 枠内'}`)
  if (r.exceedsLifetimeLimit) {
    items.push(`累計元本が生涯投資枠 ${yen(NISA_LIFETIME_LIMIT_YEN)} を超えます（${r.lifetimeLimitReachedYear === 0 ? '初期投資の時点で超過' : `${r.lifetimeLimitReachedYear}年目に到達`}）。超過分はNISA枠外（課税口座等）になります。`)
  } else {
    items.push(`累計元本は生涯投資枠 ${yen(NISA_LIFETIME_LIMIT_YEN)} の範囲内です。`)
  }
  limitsEl.replaceChildren(...items.map((t) => el('li', {}, t)))
  taxEl.textContent = `参考: 同条件を課税口座で運用し最後に売却した場合の概算税額は約 ${yen(r.taxableAccountTaxYen)}（運用益×20.315%）です。NISA枠内ならこの分が非課税になる目安です。`
  drawChart(r)
  tbody.replaceChildren(
    ...r.rows.map((row) => {
      const tr = el('tr')
      tr.append(el('td', {}, `${row.year}年`), el('td', {}, yen(row.principalYen)), el('td', {}, yen(row.valueYen)), el('td', {}, yen(row.gainYen)))
      return tr
    }),
  )
  summary.classList.remove('hidden')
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
  render(readInput())
})
$('export-json').addEventListener('click', () => download(inputToJsonBlob(readInput()), 'nisa-simulator-settings.json'))
$('import-json').addEventListener('click', () => $<HTMLInputElement>('import-file').click())
$<HTMLInputElement>('import-file').addEventListener('change', async (ev) => {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const parsed = parseInputFromJsonText(await file.text())
    fill(parsed)
    render(parsed)
  } catch (err) {
    errorsEl.textContent = err instanceof Error ? err.message : 'インポートに失敗しました。'
  } finally {
    input.value = ''
  }
})
$('export-csv').addEventListener('click', () => {
  if (!last) {
    errorsEl.textContent = '先に「試算する」を押して結果を表示してください。'
    return
  }
  download(buildCsvBlob(last), csvFileName())
})
$('reverse-btn').addEventListener('click', () => {
  const base = readInput()
  const target = parseJpNumber($<HTMLInputElement>('targetYen').value)
  if (![base.initialYen, base.annualRatePct, base.years].every(Number.isFinite) || base.initialYen < 0 || base.annualRatePct < -50 || base.annualRatePct > 50 || !Number.isInteger(base.years) || base.years < 1 || base.years > 60) {
    revOut.textContent = '上の「初期投資額・想定年利・運用年数」を正しく入力してください。'
    return
  }
  if (!Number.isFinite(target) || target <= 0) {
    revOut.textContent = '目標の評価額は0より大きい数値で入力してください。'
    return
  }
  const m = requiredMonthly(target, base.initialYen, base.annualRatePct, base.years)
  const annual = base.initialYen + m * 12
  revOut.textContent = `${base.years}年で ${yen(target)} に到達するには、毎月 約 ${yen(m)} の積立が必要です（年間 ${yen(annual)}${annual > NISA_ANNUAL_LIMIT_YEN ? '・年間枠超過' : ''}）。`
})

const initial = loadInput() ?? DEFAULT_INPUT
fill(initial)
render(initial)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
