import './style.css'
import { directLimit, estimateLimit, parseYenInput, type LimitResult } from './calc'
import { buildDonationsCsvBlob, csvFileName, parseDonationsCsv } from './csv'
import { mergeDonations, newId, normalizeMunicipality, summarize, validateDonation, donationYear } from './ledger'
import {
  jsonFileName,
  loadState,
  parseStateJson,
  saveState,
  stateToJsonBlob,
  type AppState,
} from './storage'
import { TAX_PARAMS_AS_OF } from './thresholds'

const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`

type Attrs = Record<string, string | boolean | number>
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'boolean') {
      if (v) el.setAttribute(k, '')
    } else el.setAttribute(k, String(v))
  }
  for (const c of children) el.append(c)
  return el
}

function field(label: string, input: HTMLElement, hint?: string): HTMLElement {
  const wrap = h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input)
  if (hint) wrap.append(h('span', { class: 'hint' }, hint))
  return wrap
}

function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = h('a', { href: url, download: fileName })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const currentYear = new Date().getFullYear()
let state: AppState = loadState(currentYear)
const persist = () => saveState(state)

const root = document.getElementById('app')!

// ---------- ① 上限額 ----------
const modeEstimate = h('input', { type: 'radio', name: 'mode', value: 'estimate', id: 'mode-estimate' })
const modeDirect = h('input', { type: 'radio', name: 'mode', value: 'direct', id: 'mode-direct' })

const salary = h('input', { type: 'text', inputmode: 'numeric', id: 'salary', autocomplete: 'off', placeholder: '例: 5000000' })
const social = h('input', { type: 'text', inputmode: 'numeric', id: 'social', autocomplete: 'off', placeholder: '空欄なら年収の15%で概算' })
const spouse = h('input', { type: 'checkbox', id: 'spouse' })
const dependents = h('input', { type: 'text', inputmode: 'numeric', id: 'dependents', autocomplete: 'off' })
const specific = h('input', { type: 'text', inputmode: 'numeric', id: 'specific', autocomplete: 'off' })
const other = h('input', { type: 'text', inputmode: 'numeric', id: 'other', autocomplete: 'off' })

const direct = h('input', { type: 'text', inputmode: 'numeric', id: 'direct-tax', autocomplete: 'off', placeholder: '例: 250000' })
const rateSelect = h('select', { id: 'direct-rate' })
for (const [v, t] of [
  [0.05, '5%（課税所得195万円以下）'],
  [0.1, '10%（〜330万円）'],
  [0.2, '20%（〜695万円）'],
  [0.23, '23%（〜900万円）'],
  [0.33, '33%（〜1,800万円）'],
  [0.4, '40%（〜4,000万円）'],
  [0.45, '45%（4,000万円超）'],
] as const) {
  rateSelect.append(h('option', { value: String(v) }, t))
}

const estimateBox = h(
  'div',
  { id: 'estimate-box' },
  field('給与収入（年収・額面）', salary, '半角・全角の数字、カンマ、「円」が使えます。'),
  field('社会保険料の年額', social, '源泉徴収票の「社会保険料等の金額」。空欄なら概算します。'),
  h('label', { class: 'field check' }, spouse, h('span', {}, '配偶者控除の対象となる配偶者がいる')),
  field('扶養親族（一般・16歳以上の人数）', dependents),
  field('特定扶養親族（19歳以上23歳未満の人数）', specific),
  field('その他の所得控除の合計（円）', other, '生命保険料控除・医療費控除など。住宅ローン控除・iDeCo等は別途ご確認ください。'),
)
const directBox = h(
  'div',
  { id: 'direct-box' },
  field('住民税の所得割額（年額・円）', direct, '住民税決定通知書の「所得割額（税額控除後）」。ふるさと納税を未実施の年の金額が正確です。'),
  field('所得税の税率', rateSelect, '源泉徴収票・確定申告書の課税所得から判断してください。'),
)

const result = h('div', { id: 'limit-result', class: 'result', 'aria-live': 'polite' })

function readEstimate(): LimitResult | null {
  const s = parseYenInput(salary.value)
  if (s === null || s === 0) return null
  const soc = social.value.trim() === '' ? null : parseYenInput(social.value)
  const dep = parseYenInput(dependents.value) ?? 0
  const spe = parseYenInput(specific.value) ?? 0
  const oth = parseYenInput(other.value) ?? 0
  return estimateLimit({
    annualSalaryYen: s,
    socialInsuranceYen: soc,
    hasSpouse: spouse.checked,
    dependents: dep,
    specificDependents: spe,
    otherDeductionsYen: oth,
  })
}

function currentLimit(): LimitResult | null {
  if (state.mode === 'direct') {
    const t = parseYenInput(direct.value)
    if (t === null) return null
    return directLimit(t, Number(rateSelect.value))
  }
  return readEstimate()
}

/** 入力欄のうち、空欄ではないのに数値として読めないものの名前を返す */
function invalidFields(): string[] {
  const checks: Array<[string, HTMLInputElement, boolean]> = state.mode === 'direct'
    ? [['住民税の所得割額', direct, false]]
    : [['給与収入', salary, false], ['社会保険料', social, true], ['扶養親族の人数', dependents, true], ['特定扶養親族の人数', specific, true], ['その他の所得控除', other, true]]
  return checks.filter(([, el, _optional]) => el.value.trim() !== '' && parseYenInput(el.value) === null).map(([n]) => n)
}

function renderResult(): LimitResult | null {
  const r = currentLimit()
  result.replaceChildren()
  const bad = invalidFields()
  if (bad.length > 0) {
    result.append(h('p', { class: 'warn', id: 'input-error', role: 'alert' }, `${bad.join('、')}は0以上の整数で入力してください（数字以外は計算に使われません）。`))
  }
  if (!r) {
    result.append(h('p', { class: 'muted' }, state.mode === 'direct' ? '所得割額を入力すると目安が表示されます。' : '給与収入を入力すると目安が表示されます。'))
    return null
  }
  if (r.limitYen === null) {
    result.append(h('p', { class: 'warn' }, '計算できませんでした。入力内容をご確認ください。'))
    return r
  }
  result.append(
    h('p', { class: 'muted' }, '控除上限額の目安（自己負担2,000円を含む寄附金額）'),
    h('p', { class: 'big', id: 'limit-value' }, yen(r.limitYen)),
  )
  if (r.limitYen === 0) result.append(h('p', { class: 'warn' }, '住民税の所得割額が0円のため、控除は受けられない見込みです。'))
  const detail = h('ul', { class: 'detail' })
  detail.append(h('li', {}, `住民税の所得割額: ${yen(r.residentIncomeTaxYen)}`))
  detail.append(h('li', {}, `所得税率: ${Math.round(r.incomeTaxRate * 100)}%`))
  if (r.breakdown) {
    detail.append(h('li', {}, `給与所得: ${yen(r.breakdown.salaryIncomeYen)} ／ 社会保険料: ${yen(r.breakdown.socialInsuranceYen)}`))
    detail.append(h('li', {}, `課税所得（所得税）: ${yen(r.breakdown.incomeTaxTaxableYen)} ／ （住民税）: ${yen(r.breakdown.residentTaxTaxableYen)}`))
  }
  result.append(detail)
  return r
}

// ---------- ② 寄付記録 ----------
const yearInput = h('input', { type: 'number', id: 'year', min: 2000, max: 2100, step: 1 })
const dDate = h('input', { type: 'date', id: 'd-date' })
const dName = h('input', { type: 'text', id: 'd-name', maxlength: 60, autocomplete: 'off', placeholder: '例: ○○県△△市' })
const dAmount = h('input', { type: 'text', inputmode: 'numeric', id: 'd-amount', autocomplete: 'off', placeholder: '例: 30000' })
const dOneStop = h('input', { type: 'checkbox', id: 'd-onestop' })
const formError = h('p', { class: 'warn', id: 'form-error', role: 'alert' })
const addBtn = h('button', { type: 'button', id: 'add-btn', class: 'primary' }, '寄付を追加')
const tbody = h('tbody', { id: 'donation-rows' })
const summaryBox = h('div', { id: 'summary', class: 'result', 'aria-live': 'polite' })
const ioMessage = h('p', { id: 'io-message', class: 'muted', role: 'status' })

function renderLedger(limit: LimitResult | null): void {
  const rows = state.donations
    .filter((d) => donationYear(d) === state.year)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  tbody.replaceChildren()
  if (rows.length === 0) {
    tbody.append(h('tr', {}, h('td', { colspan: 5, class: 'muted' }, `${state.year}年の寄付記録はまだありません。`)))
  }
  for (const d of rows) {
    const del = h('button', { type: 'button', class: 'danger', 'data-id': d.id, 'aria-label': `${d.municipality} ${d.date} の記録を削除` }, '削除')
    del.addEventListener('click', () => {
      state.donations = state.donations.filter((x) => x.id !== d.id)
      persist()
      refresh()
    })
    tbody.append(
      h('tr', {}, h('td', {}, d.date), h('td', {}, d.municipality), h('td', { class: 'num' }, yen(d.amountYen)), h('td', {}, d.oneStop ? 'あり' : 'なし'), h('td', {}, del)),
    )
  }
  const s = summarize(state.donations, state.year, limit?.limitYen ?? null)
  summaryBox.replaceChildren(
    h('p', {}, `${s.year}年の寄付合計: `, h('strong', { id: 'total' }, yen(s.totalYen)), `（${s.count}件）`),
  )
  if (s.remainingYen !== null) {
    summaryBox.append(h('p', {}, `上限の目安までの残り枠: `, h('strong', { id: 'remaining' }, yen(s.remainingYen))))
    if (s.overYen && s.overYen > 0) {
      summaryBox.append(h('p', { class: 'warn', id: 'over-warn' }, `目安の上限を ${yen(s.overYen)} 超えています。超えた分は自己負担になる可能性があります。`))
    }
  } else {
    summaryBox.append(h('p', { class: 'muted' }, '上限額を試算すると、残り枠もここに表示されます。'))
  }
  summaryBox.append(h('p', {}, `ワンストップ特例を使う自治体数: ${s.oneStopMunicipalities}／5`))
  if (s.oneStopExceeded) {
    summaryBox.append(h('p', { class: 'warn', id: 'onestop-warn' }, 'ワンストップ特例は寄附先が5自治体までです。6自治体以上の場合は確定申告が必要です。'))
  }
}

function refresh(): void {
  const lim = renderResult()
  renderLedger(lim)
}

function syncFromState(): void {
  modeEstimate.checked = state.mode === 'estimate'
  modeDirect.checked = state.mode === 'direct'
  estimateBox.hidden = state.mode !== 'estimate'
  directBox.hidden = state.mode !== 'direct'
  salary.value = state.salary
  social.value = state.socialInsurance
  spouse.checked = state.hasSpouse
  dependents.value = state.dependents
  specific.value = state.specificDependents
  other.value = state.otherDeductions
  direct.value = state.residentTaxDirect
  rateSelect.value = String(state.incomeTaxRateDirect)
  yearInput.value = String(state.year)
}

function readInputsToState(): void {
  state.mode = modeDirect.checked ? 'direct' : 'estimate'
  state.salary = salary.value
  state.socialInsurance = social.value
  state.hasSpouse = spouse.checked
  state.dependents = dependents.value
  state.specificDependents = specific.value
  state.otherDeductions = other.value
  state.residentTaxDirect = direct.value
  state.incomeTaxRateDirect = Number(rateSelect.value)
  const y = Number(yearInput.value)
  if (Number.isInteger(y) && y >= 2000 && y <= 2100) state.year = y
}

for (const el of [salary, social, spouse, dependents, specific, other, direct, rateSelect, yearInput, modeEstimate, modeDirect]) {
  const handler = () => {
    readInputsToState()
    estimateBox.hidden = state.mode !== 'estimate'
    directBox.hidden = state.mode !== 'direct'
    persist()
    refresh()
  }
  el.addEventListener('input', handler)
  el.addEventListener('change', handler)
}

addBtn.addEventListener('click', () => {
  const amount = parseYenInput(dAmount.value)
  const candidate = {
    date: dDate.value,
    municipality: normalizeMunicipality(dName.value),
    amountYen: amount ?? NaN,
    oneStop: dOneStop.checked,
  }
  const err = validateDonation(candidate)
  formError.textContent = err ?? ''
  if (err) return
  state.donations.push({ id: newId(), ...candidate })
  state.year = Number(candidate.date.slice(0, 4))
  yearInput.value = String(state.year)
  dName.value = ''
  dAmount.value = ''
  dOneStop.checked = false
  persist()
  refresh()
})

// ---------- 入出力 ----------
const csvFile = h('input', { type: 'file', accept: '.csv,text/csv', id: 'csv-file', hidden: true })
const jsonFile = h('input', { type: 'file', accept: '.json,application/json', id: 'json-file', hidden: true })
const exportCsv = h('button', { type: 'button', id: 'export-csv' }, '寄付記録をCSVで保存')
const importCsv = h('button', { type: 'button', id: 'import-csv' }, 'CSVから追加')
const exportJson = h('button', { type: 'button', id: 'export-json' }, '全データをバックアップ(JSON)')
const importJson = h('button', { type: 'button', id: 'import-json' }, 'バックアップから復元')

exportCsv.addEventListener('click', () => download(buildDonationsCsvBlob(state.donations), csvFileName()))
exportJson.addEventListener('click', () => download(stateToJsonBlob(state), jsonFileName()))
importCsv.addEventListener('click', () => csvFile.click())
importJson.addEventListener('click', () => jsonFile.click())

csvFile.addEventListener('change', async () => {
  const f = csvFile.files?.[0]
  csvFile.value = ''
  if (!f) return
  try {
    if (f.size > 2_000_000) throw new Error('ファイルが大きすぎます。')
    const { added, skipped } = mergeDonations(state.donations, parseDonationsCsv(await f.text()))
    state.donations.push(...added)
    persist()
    refresh()
    ioMessage.textContent = `${added.length}件の寄付記録を追加しました。` + (skipped > 0 ? `（登録済みと同じ内容の${skipped}件は追加していません）` : '')
  } catch (e) {
    ioMessage.textContent = `CSVを読み込めませんでした: ${(e as Error).message}`
  }
})
jsonFile.addEventListener('change', async () => {
  const f = jsonFile.files?.[0]
  jsonFile.value = ''
  if (!f) return
  try {
    if (f.size > 5_000_000) throw new Error('ファイルが大きすぎます。')
    state = parseStateJson(await f.text(), currentYear)
    persist()
    syncFromState()
    refresh()
    ioMessage.textContent = 'バックアップから復元しました。'
  } catch (e) {
    ioMessage.textContent = `読み込めませんでした: ${(e as Error).message}`
  }
})

// ---------- 画面構築 ----------
root.append(
  h(
    'header',
    {},
    h('h1', {}, 'ふるさと納税 上限額・寄付記録'),
    h('p', { class: 'lead' }, '登録不要・オフラインでも使えます。入力した内容はこのブラウザの中だけに保存され、外部へ送信されません。'),
  ),
  h(
    'main',
    {},
    h(
      'section',
      {},
      h('h2', {}, '① 控除上限額の目安'),
      h(
        'div',
        { class: 'modes', role: 'radiogroup', 'aria-label': '計算方法' },
        h('label', {}, modeEstimate, ' 年収から概算する'),
        h('label', {}, modeDirect, ' 住民税の所得割額から計算する（より正確）'),
      ),
      estimateBox,
      directBox,
      result,
    ),
    h(
      'section',
      {},
      h('h2', {}, '② 寄付の記録'),
      field('集計する年（1月〜12月の決済分）', yearInput, '寄付は12月31日までに決済を完了した分がその年の対象になります。'),
      h(
        'div',
        { class: 'form-grid' },
        field('寄付日', dDate),
        field('自治体名', dName),
        field('寄附金額（円）', dAmount),
        h('label', { class: 'field check' }, dOneStop, h('span', {}, 'ワンストップ特例を使う')),
      ),
      formError,
      addBtn,
      h(
        'div',
        { class: 'table-wrap' },
        h(
          'table',
          {},
          h('thead', {}, h('tr', {}, h('th', {}, '寄付日'), h('th', {}, '自治体'), h('th', { class: 'num' }, '金額'), h('th', {}, 'ワンストップ'), h('th', {}, ''))),
          tbody,
        ),
      ),
      summaryBox,
      h('div', { class: 'actions' }, exportCsv, importCsv, exportJson, importJson),
      ioMessage,
      csvFile,
      jsonFile,
    ),
    h(
      'section',
      { class: 'notes' },
      h('h2', {}, 'ご利用にあたって'),
      h('ul', {}, 
        h('li', {}, '表示される金額は一般的な試算による目安であり、実際の控除額を保証するものではありません。正確な金額は住民税決定通知書・確定申告の内容および各自治体・税理士にご確認ください。'),
        h('li', {}, `税制の数値は ${TAX_PARAMS_AS_OF} 時点で把握した情報に基づきます（令和8年分所得税・令和9年度住民税）。`),
        h('li', {}, '住宅ローン控除・配当所得・事業所得・不動産所得・年の途中での退職などがある場合、目安から大きくずれることがあります。その場合は住民税の所得割額から計算する方法をお使いください。'),
        h('li', {}, 'データはこのブラウザにのみ保存されます。ブラウザのデータを消去すると失われるため、定期的にバックアップを保存してください。'),
      ),
    ),
  ),
  h('footer', {}, 'ふるさと納税 上限額・寄付記録 v0.1.0'),
)

syncFromState()
refresh()

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
