import './style.css'
import { calculateLimit, validateLimitInput, SAFE_RATIO, type LimitInput, type LimitResult } from './calc'
import {
  ONESTOP_MAX_MUNICIPALITIES,
  daysUntilYearEnd,
  donationsOfYear,
  newId,
  onestopMunicipalityCount,
  totalAmount,
  validateDonation,
  type Donation,
  type DonationMethod,
} from './donations'
import { buildDonationsCsvBlob, csvDownloadFileName } from './csv'
import { defaultInput, loadState, parseStateFromJsonText, saveState, stateToJsonBlob, type AppState } from './storage'
import { AS_OF, SOURCE_NOTE } from './taxParams'

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

app.innerHTML = `
  <h1>ふるさと納税 控除上限プランナー</h1>
  <p class="subtitle">控除上限額を試算し、今年の寄附の記録と残り枠を管理します。</p>
  <div>
    <span class="privacy-badge">登録不要</span>
    <span class="privacy-badge">入力データは外部送信されません</span>
    <span class="privacy-badge">オフラインでも利用可能</span>
  </div>

  <form id="limit-form" novalidate>
    <div class="field">
      <label for="year">対象の年（寄附をする年）</label>
      <input type="number" id="year" name="year" min="2000" max="2100" step="1" required />
    </div>
    <div class="mode-switch" role="radiogroup" aria-label="計算モード">
      <label><input type="radio" name="mode" value="estimate" /> 目安モード（年収から概算）</label>
      <label><input type="radio" name="mode" value="exact" /> 正確モード（住民税決定通知書の所得割額）</label>
    </div>

    <div id="estimate-fields">
      <div class="field"><label for="salaryYen">給与年収（額面・円）</label>
        <input type="number" id="salaryYen" name="salaryYen" min="0" step="1" /></div>
      <div class="field"><label for="socialInsuranceYen">社会保険料の年額（円・0で年収の15%として概算）</label>
        <input type="number" id="socialInsuranceYen" name="socialInsuranceYen" min="0" step="1" /></div>
      <div class="field"><label><input type="checkbox" id="hasSpouse" name="hasSpouse" /> 配偶者控除の対象となる配偶者がいる</label></div>
      <div class="field"><label for="generalDependents">扶養親族の人数（16〜18歳）</label>
        <input type="number" id="generalDependents" name="generalDependents" min="0" step="1" /></div>
      <div class="field"><label for="specificDependents">扶養親族の人数（19〜22歳）</label>
        <input type="number" id="specificDependents" name="specificDependents" min="0" step="1" /></div>
      <div class="field"><label for="otherDeductionYen">その他の所得控除の合計（円・生命保険料・iDeCo・医療費など）</label>
        <input type="number" id="otherDeductionYen" name="otherDeductionYen" min="0" step="1" /></div>
      <div class="field"><label for="residentTaxCreditYen">住民税の税額控除（円・住宅ローン控除の住民税分など）</label>
        <input type="number" id="residentTaxCreditYen" name="residentTaxCreditYen" min="0" step="1" /></div>
    </div>

    <div id="exact-fields" class="hidden">
      <div class="field"><label for="residentIncomeTaxYen">住民税の所得割額（円・調整控除後。決定通知書で確認）</label>
        <input type="number" id="residentIncomeTaxYen" name="residentIncomeTaxYen" min="0" step="1" /></div>
      <div class="field"><label for="incomeTaxRatePercent">所得税の税率（%）</label>
        <select id="incomeTaxRatePercent" name="incomeTaxRatePercent">
          <option value="5">5%</option><option value="10">10%</option><option value="20">20%</option>
          <option value="23">23%</option><option value="33">33%</option><option value="40">40%</option><option value="45">45%</option>
        </select></div>
    </div>

    <div class="errors" id="errors" role="alert"></div>
    <div class="actions">
      <button type="submit">上限額を試算する</button>
    </div>
  </form>

  <div class="panel hidden" id="limit-panel">
    <h2>控除上限額の目安</h2>
    <p>全額控除される寄附額の上限（自己負担2,000円を含む）</p>
    <p class="big-number" id="limit-yen"></p>
    <p>安全側の目安（上限の8割）: <strong id="safe-limit-yen"></strong></p>
    <p class="note" id="limit-detail"></p>
    <div class="deadline" id="deadline"></div>
  </div>

  <div class="panel" id="donation-panel">
    <h2>寄附の記録</h2>
    <div id="donation-summary"></div>
    <div class="progress"><div id="progress-bar" style="width:0%"></div></div>
    <div class="errors" id="donation-errors" role="alert"></div>
    <form id="donation-form" novalidate>
      <div class="field"><label for="d-date">寄附日</label><input type="date" id="d-date" required /></div>
      <div class="field"><label for="d-municipality">自治体名</label><input type="text" id="d-municipality" maxlength="60" required /></div>
      <div class="field"><label for="d-amount">寄附金額（円）</label><input type="number" id="d-amount" min="1" step="1" required /></div>
      <div class="field"><label for="d-method">申請方法</label>
        <select id="d-method"><option value="onestop">ワンストップ特例</option><option value="tax-return">確定申告</option></select></div>
      <div class="actions"><button type="submit" id="add-donation">寄附を記録する</button></div>
    </form>
    <table>
      <thead><tr><th>寄附日</th><th>自治体</th><th>金額</th><th>申請方法</th><th></th></tr></thead>
      <tbody id="donation-body"></tbody>
    </table>
    <div class="actions">
      <button type="button" class="secondary" id="export-csv">寄附記録をCSVでダウンロード</button>
      <button type="button" class="secondary" id="export-json">データをエクスポート(JSON)</button>
      <button type="button" class="secondary" id="import-json">データをインポート(JSON)</button>
      <input type="file" id="import-file" accept="application/json" class="hidden" />
    </div>
  </div>

  <div class="disclaimer">
    <strong>免責事項:</strong>
    本ツールは一般的な試算を簡易に行うものであり、税務上の助言に代わるものではありません。
    実際の控除額は、その年の所得・控除・お住まいの自治体の扱いによって異なります。
    ${SOURCE_NOTE}
    寄附前に、お住まいの市区町村・税務署、または税理士などの専門家にご確認ください。
    ワンストップ特例の申請書は原則として翌年1月10日必着、確定申告は翌年の申告期間内に行います（最新の情報は各自でご確認ください）。
  </div>
  <footer>入力データはこの端末のブラウザ内にのみ保存されます（サーバーへの送信は行いません）。基準日: ${AS_OF}</footer>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const limitForm = $<HTMLFormElement>('limit-form')
const errorsEl = $<HTMLDivElement>('errors')
const limitPanel = $<HTMLDivElement>('limit-panel')
const donationForm = $<HTMLFormElement>('donation-form')
const donationErrors = $<HTMLDivElement>('donation-errors')
const importFile = $<HTMLInputElement>('import-file')

const yen = (n: number) => Math.round(n).toLocaleString('ja-JP') + '円'

let state: AppState = loadState() ?? {
  version: 1,
  year: new Date().getFullYear(),
  input: defaultInput(),
  donations: [],
}
let lastLimit: LimitResult | null = null

const numFields = [
  'salaryYen',
  'socialInsuranceYen',
  'generalDependents',
  'specificDependents',
  'otherDeductionYen',
  'residentTaxCreditYen',
  'residentIncomeTaxYen',
] as const

function fillForm(): void {
  $<HTMLInputElement>('year').value = String(state.year)
  for (const k of numFields) $<HTMLInputElement>(k).value = String(state.input[k])
  $<HTMLInputElement>('hasSpouse').checked = state.input.hasSpouse
  $<HTMLSelectElement>('incomeTaxRatePercent').value = String(state.input.incomeTaxRatePercent)
  const radio = limitForm.querySelector<HTMLInputElement>(`input[name="mode"][value="${state.input.mode}"]`)
  if (radio) radio.checked = true
  toggleMode()
}

function toggleMode(): void {
  const mode = limitForm.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value
  $('estimate-fields').classList.toggle('hidden', mode === 'exact')
  $('exact-fields').classList.toggle('hidden', mode !== 'exact')
}

function readForm(): { year: number; input: LimitInput } {
  const input: LimitInput = { ...state.input }
  input.mode = limitForm.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value === 'exact' ? 'exact' : 'estimate'
  const exactKeys = ['residentIncomeTaxYen']
  for (const k of numFields) {
    // 空欄は 0 ではなく NaN として扱い、検証でエラーにする。非表示モード側の項目は前回値を保持する
    const hiddenSide = input.mode === 'exact' ? !exactKeys.includes(k) : exactKeys.includes(k)
    if (hiddenSide) continue
    const raw = $<HTMLInputElement>(k).value.trim()
    input[k] = raw === '' ? NaN : Number(raw)
  }
  input.hasSpouse = $<HTMLInputElement>('hasSpouse').checked
  input.incomeTaxRatePercent = Number($<HTMLSelectElement>('incomeTaxRatePercent').value)
  return { year: Number($<HTMLInputElement>('year').value), input }
}

function renderLimit(): void {
  const errors = validateLimitInput(state.input)
  errorsEl.textContent = errors.join(' ')
  if (errors.length > 0) {
    limitPanel.classList.add('hidden')
    lastLimit = null
    renderDonations()
    return
  }
  const r = calculateLimit(state.input)
  lastLimit = r
  $('limit-yen').textContent = yen(r.limitYen)
  $('safe-limit-yen').textContent = yen(r.safeLimitYen)
  $('limit-detail').textContent =
    `${r.estimated ? '概算した' : '入力した'}住民税の所得割額: ${yen(r.residentIncomeTaxYen)} / 所得税率: ${r.incomeTaxRatePercent}%` +
    (r.estimated ? '（目安モードは概算です。正確な額は住民税決定通知書の値を正確モードに入力してください）' : '')
  const days = daysUntilYearEnd(new Date(), state.year)
  $('deadline').textContent =
    days > 0
      ? `${state.year}年の寄附は12月31日まで（あと${days}日）。決済方法により反映日が異なるため、余裕をもって手続きしてください。`
      : `${state.year}年の寄附期限（12月31日）は過ぎています。`
  limitPanel.classList.remove('hidden')
  renderDonations()
}

function renderDonations(): void {
  const list = donationsOfYear(state.donations, state.year).sort((a, b) => a.date.localeCompare(b.date))
  const total = totalAmount(list)
  const summary = $('donation-summary')
  const bar = $('progress-bar')
  const count = onestopMunicipalityCount(list)
  let text = `${state.year}年の寄附合計: ${yen(total)}`
  if (lastLimit) {
    const remain = lastLimit.limitYen - total
    text += ` / 上限まで残り: ${remain >= 0 ? yen(remain) : '上限を超えています（超過 ' + yen(-remain) + '）'}`
    const pct = lastLimit.limitYen > 0 ? Math.min(100, (total / lastLimit.limitYen) * 100) : 0
    bar.style.width = pct.toFixed(1) + '%'
    bar.classList.toggle('over', remain < 0)
  } else {
    bar.style.width = '0%'
  }
  summary.textContent = text
  if (count > ONESTOP_MAX_MUNICIPALITIES) {
    const warn = document.createElement('p')
    warn.className = 'warn'
    warn.textContent = `ワンストップ特例の寄附先が${count}自治体です（上限は${ONESTOP_MAX_MUNICIPALITIES}自治体）。確定申告が必要になります。`
    summary.appendChild(warn)
  }
  if (lastLimit && total > lastLimit.safeLimitYen && total <= lastLimit.limitYen) {
    const info = document.createElement('p')
    info.className = 'note'
    info.textContent = `安全側の目安（上限の${SAFE_RATIO * 100}%）を超えています。`
    summary.appendChild(info)
  }

  const body = $<HTMLTableSectionElement>('donation-body')
  body.replaceChildren()
  for (const d of list) {
    const tr = document.createElement('tr')
    const cells = [d.date, d.municipality, yen(d.amountYen), d.method === 'onestop' ? 'ワンストップ' : '確定申告']
    for (const c of cells) {
      const td = document.createElement('td')
      td.textContent = c
      tr.appendChild(td)
    }
    const td = document.createElement('td')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'secondary delete-donation'
    btn.textContent = '削除'
    btn.addEventListener('click', () => {
      state.donations = state.donations.filter((x) => x.id !== d.id)
      persist()
      renderDonations()
    })
    td.appendChild(btn)
    tr.appendChild(td)
    body.appendChild(tr)
  }
}

function persist(): void {
  saveState(state)
}

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

limitForm.addEventListener('submit', (e) => {
  e.preventDefault()
  const { year, input } = readForm()
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    errorsEl.textContent = '対象の年は2000〜2100の整数で入力してください。'
    return
  }
  const errors = validateLimitInput(input)
  if (errors.length > 0) {
    errorsEl.textContent = errors.join(' ')
    limitPanel.classList.add('hidden')
    lastLimit = null
    renderDonations()
    return
  }
  state.year = year
  state.input = input
  persist()
  renderLimit()
})

limitForm.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', toggleMode))

donationForm.addEventListener('submit', (e) => {
  e.preventDefault()
  const draft: Omit<Donation, 'id'> = {
    date: $<HTMLInputElement>('d-date').value,
    municipality: $<HTMLInputElement>('d-municipality').value.trim(),
    amountYen: Number($<HTMLInputElement>('d-amount').value),
    method: $<HTMLSelectElement>('d-method').value as DonationMethod,
  }
  const errors = validateDonation(draft)
  donationErrors.textContent = errors.join(' ')
  if (errors.length > 0) return
  state.donations.push({ id: newId(), ...draft })
  persist()
  $<HTMLInputElement>('d-municipality').value = ''
  $<HTMLInputElement>('d-amount').value = ''
  renderDonations()
})

$('export-csv').addEventListener('click', () => {
  download(buildDonationsCsvBlob(donationsOfYear(state.donations, state.year)), csvDownloadFileName())
})
$('export-json').addEventListener('click', () => {
  download(stateToJsonBlob(state), 'furusato-limit-planner-data.json')
})
$('import-json').addEventListener('click', () => importFile.click())
importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0]
  if (!file) return
  try {
    state = parseStateFromJsonText(await file.text())
    persist()
    fillForm()
    renderLimit()
    donationErrors.textContent = ''
  } catch (err) {
    donationErrors.textContent = err instanceof Error ? err.message : 'インポートに失敗しました。'
  } finally {
    importFile.value = ''
  }
})

$<HTMLInputElement>('d-date').value = new Date().toISOString().slice(0, 10)
fillForm()
renderLimit()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 登録に失敗しても通常利用は継続できる
    })
  })
}
