import './style.css'
import {
  AS_OF, TARGET_YEAR, calculateLimit, daysUntilDeadline, parseYenText, summarizeLedger, validateDonation,
  validateTaxInput, type Donation, type DonationMethod, type LimitResult, type TaxInput,
} from './calc'
import { DEFAULT_INPUT, dataToJsonBlob, jsonFileName, loadData, newId, parseAppData, saveData, type AppData } from './storage'
import { buildLedgerCsv, buildResultCsv, csvBlob, csvFileName } from './csv'

const SOURCE_NOTE =
  `計算は国税庁・総務省が公表する制度（給与所得控除・基礎控除・所得税率・住民税の調整控除、ふるさと納税の控除上限額の考え方）を基にした一般的な目安です。` +
  `令和8年度税制改正による令和8年分・令和9年度住民税の水準を前提にしていますが、改正内容の解釈は今後の公表資料で変わる可能性があります（基準日: ${AS_OF}）。`

const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

app.innerHTML = `
  <h1>ふるさと納税 上限額シミュレーター</h1>
  <p class="subtitle">${TARGET_YEAR}年分の寄附の控除上限額の目安を試算し、寄附額の累計と残り枠を管理します。</p>
  <div>
    <span class="privacy-badge">登録不要</span>
    <span class="privacy-badge">入力データは外部送信されません</span>
    <span class="privacy-badge">オフラインでも利用可能</span>
  </div>
  <p class="deadline" id="deadline"></p>
  <form id="sim-form" novalidate>
    <h2>1. 年収・家族構成</h2>
    <div class="field">
      <label for="salaryYen">給与収入（年収・額面・円）</label>
      <input type="text" inputmode="numeric" id="salaryYen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="socialInsuranceYen">社会保険料の年額（円・空欄なら給与収入の15%で概算）</label>
      <input type="text" inputmode="numeric" id="socialInsuranceYen" autocomplete="off" />
    </div>
    <div class="field check"><label><input type="checkbox" id="spouse" /> 控除対象の配偶者がいる（配偶者の合計所得が62万円以下＝給与のみなら年収136万円以下が目安）</label></div>
    <div class="row3">
      <div class="field"><label for="generalDependents">一般の扶養（人）</label><input type="text" inputmode="numeric" id="generalDependents" autocomplete="off" /></div>
      <div class="field"><label for="specificDependents">特定扶養 19〜22歳（人）</label><input type="text" inputmode="numeric" id="specificDependents" autocomplete="off" /></div>
      <div class="field"><label for="elderlyDependents">老人扶養 70歳以上（人）</label><input type="text" inputmode="numeric" id="elderlyDependents" autocomplete="off" /></div>
    </div>
    <div class="field">
      <label for="otherDeductionYen">その他の所得控除の合計（円・医療費控除、iDeCo等。なければ0）</label>
      <input type="text" inputmode="numeric" id="otherDeductionYen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="residentTaxCreditYen">住民税から差し引かれる税額控除（円・住宅ローン控除の住民税分等。なければ0）</label>
      <input type="text" inputmode="numeric" id="residentTaxCreditYen" autocomplete="off" />
    </div>
    <div class="errors" id="errors" role="alert"></div>
    <div class="actions"><button type="submit">上限額を試算する</button></div>
  </form>
  <section class="summary hidden" id="summary">
    <h2>試算結果</h2>
    <p class="big">控除上限額の目安: <strong id="limit"></strong></p>
    <p>余裕を見た目安（上限額の90%）: <strong id="safe-limit"></strong>　／　自己負担: ${yen(2000)}</p>
    <table><tbody id="result-body"></tbody></table>
    <div class="actions"><button type="button" class="secondary" id="export-result-csv">試算結果をCSVでダウンロード</button></div>
  </section>
  <section class="ledger" id="ledger-section">
    <h2>2. 寄附台帳（${TARGET_YEAR}年分の累計と残り枠）</h2>
    <form id="donation-form" novalidate>
      <div class="row3">
        <div class="field"><label for="d-date">寄附日</label><input type="date" id="d-date" /></div>
        <div class="field"><label for="d-muni">自治体名</label><input type="text" id="d-muni" maxlength="50" autocomplete="off" /></div>
        <div class="field"><label for="d-amount">寄附額（円）</label><input type="text" inputmode="numeric" id="d-amount" autocomplete="off" /></div>
      </div>
      <div class="field">
        <label for="d-method">申請方法</label>
        <select id="d-method"><option value="onestop">ワンストップ特例</option><option value="kakutei">確定申告</option></select>
      </div>
      <div class="errors" id="donation-errors" role="alert"></div>
      <div class="actions"><button type="submit">寄附を追加</button></div>
    </form>
    <p id="ledger-summary" class="big"></p>
    <div id="ledger-warnings"></div>
    <div class="table-wrap">
      <table id="ledger-table">
        <thead><tr><th>寄附日</th><th>自治体</th><th>寄附額</th><th>申請方法</th><th>書類手続き</th><th></th></tr></thead>
        <tbody id="ledger-body"></tbody>
      </table>
    </div>
    <div class="actions"><button type="button" class="secondary" id="export-ledger-csv">台帳をCSVでダウンロード</button></div>
  </section>
  <section>
    <h2>3. データのバックアップ</h2>
    <p class="note">入力内容と台帳はこの端末のブラウザ内にだけ保存されます。ブラウザのデータを消すと失われるため、JSONでバックアップしてください。</p>
    <div class="actions">
      <button type="button" class="secondary" id="export-json">データをエクスポート(JSON)</button>
      <button type="button" class="secondary" id="import-json">データをインポート(JSON)</button>
      <input type="file" id="import-file" accept="application/json,.json" class="hidden" />
    </div>
    <div class="errors" id="import-errors" role="alert"></div>
  </section>
  <div class="disclaimer">
    <strong>免責事項:</strong>
    本ツールは給与収入のみの会社員等を想定した一般的な試算であり、実際の控除上限額や税額を保証するものではなく、税務上の助言に代わるものでもありません。
    個人事業主・年金収入・複数の収入がある方、医療費控除や住宅ローン控除（初年度）等がある方は結果が大きく異なる場合があります。
    ${SOURCE_NOTE}
    寄附の最終判断の前には、お住まいの自治体や総務省「ふるさと納税ポータルサイト」の情報、または税理士等の専門家にご確認ください。
  </div>
  <footer>入力データはこの端末のブラウザ内にのみ保存されます（サーバーへの送信は行いません）。基準日: ${AS_OF}</footer>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const saved = loadData()
let state: AppData = saved ?? { version: 1, input: { ...DEFAULT_INPUT }, ledger: [] }
let lastResult: LimitResult | null = null

const intFields = ['salaryYen', 'generalDependents', 'specificDependents', 'elderlyDependents', 'otherDeductionYen', 'residentTaxCreditYen'] as const

function fillForm(i: TaxInput): void {
  for (const k of intFields) $<HTMLInputElement>(k).value = String(i[k])
  $<HTMLInputElement>('socialInsuranceYen').value = i.socialInsuranceYen === null ? '' : String(i.socialInsuranceYen)
  $<HTMLInputElement>('spouse').checked = i.spouse
}

function readForm(): { input: TaxInput; errors: string[] } {
  const errors: string[] = []
  const get = (id: string, label: string, emptyAsZero: boolean): number => {
    const v = parseYenText($<HTMLInputElement>(id).value)
    if (v === null) {
      if (emptyAsZero) return 0
      errors.push(`${label}を入力してください。`)
      return NaN
    }
    if (Number.isNaN(v)) errors.push(`${label}は半角または全角の数字で入力してください。`)
    return v
  }
  const sRaw = parseYenText($<HTMLInputElement>('socialInsuranceYen').value)
  if (sRaw !== null && Number.isNaN(sRaw)) errors.push('社会保険料は数字で入力してください（空欄なら概算します）。')
  const input: TaxInput = {
    salaryYen: get('salaryYen', '給与収入', false),
    socialInsuranceYen: sRaw === null ? null : sRaw,
    spouse: $<HTMLInputElement>('spouse').checked,
    generalDependents: get('generalDependents', '一般の扶養', true),
    specificDependents: get('specificDependents', '特定扶養', true),
    elderlyDependents: get('elderlyDependents', '老人扶養', true),
    otherDeductionYen: get('otherDeductionYen', 'その他の所得控除', true),
    residentTaxCreditYen: get('residentTaxCreditYen', '住民税の税額控除', true),
  }
  if (errors.length === 0) errors.push(...validateTaxInput(input))
  return { input, errors: [...new Set(errors)] }
}

function setErrors(el: HTMLElement, errors: string[]): void {
  el.textContent = errors.join(' ')
}

function persist(): void {
  saveData(state)
}

function renderResult(r: LimitResult): void {
  $('summary').classList.remove('hidden')
  $('limit').textContent = yen(r.limitYen)
  $('safe-limit').textContent = yen(r.safeLimitYen)
  const rows: [string, string][] = [
    ['給与所得控除後の金額（給与所得）', yen(r.salaryIncomeYen)],
    ['社会保険料' + (r.socialInsuranceEstimated ? '（給与収入の15%で概算）' : ''), yen(r.socialInsuranceYen)],
    ['所得税の課税所得 / 税率', `${yen(r.incomeTaxTaxableYen)} / ${Math.round(r.incomeTaxRate * 100)}%`],
    ['住民税の課税所得', yen(r.residentTaxableYen)],
    ['住民税の所得割額（調整控除・税額控除後）', yen(r.residentLevyYen)],
  ]
  const body = $('result-body')
  body.replaceChildren()
  for (const [k, v] of rows) {
    const tr = document.createElement('tr')
    const th = document.createElement('th')
    th.textContent = k
    const td = document.createElement('td')
    td.textContent = v
    tr.append(th, td)
    body.append(tr)
  }
  if (r.limitYen === 0) {
    const tr = document.createElement('tr')
    const td = document.createElement('td')
    td.colSpan = 2
    td.textContent = '住民税の所得割額がないため、寄附しても控除される額はほぼありません。'
    tr.append(td)
    body.append(tr)
  }
}

function recalc(): void {
  const { input, errors } = readForm()
  setErrors($('errors'), errors)
  if (errors.length > 0) {
    lastResult = null
    $('summary').classList.add('hidden')
  } else {
    state.input = input
    lastResult = calculateLimit(input)
    renderResult(lastResult)
    persist()
  }
  renderLedger()
}

function renderLedger(): void {
  const body = $('ledger-body')
  body.replaceChildren()
  const sorted = [...state.ledger].sort((a, b) => a.date.localeCompare(b.date))
  for (const e of sorted) {
    const tr = document.createElement('tr')
    const cells = [e.date, e.municipality, yen(e.amountYen), e.method === 'onestop' ? 'ワンストップ特例' : '確定申告']
    for (const c of cells) {
      const td = document.createElement('td')
      td.textContent = c
      tr.append(td)
    }
    const tdDone = document.createElement('td')
    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.checked = e.documentsDone
    cb.setAttribute('aria-label', `${e.municipality}の書類手続き完了`)
    cb.addEventListener('change', () => {
      e.documentsDone = cb.checked
      persist()
    })
    tdDone.append(cb)
    const tdDel = document.createElement('td')
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'secondary small'
    del.textContent = '削除'
    del.addEventListener('click', () => {
      state.ledger = state.ledger.filter((x) => x.id !== e.id)
      persist()
      renderLedger()
    })
    tdDel.append(del)
    tr.append(tdDone, tdDel)
    body.append(tr)
  }
  const s = summarizeLedger(state.ledger, lastResult ? lastResult.limitYen : null)
  let text = `${TARGET_YEAR}年分の寄附累計: ${yen(s.targetTotalYen)}（${s.targetCount}件）`
  if (s.remainingYen !== null) {
    text += s.remainingYen >= 0 ? ` ／ 上限額の目安までの残り: ${yen(s.remainingYen)}` : ` ／ 上限額の目安を ${yen(-s.remainingYen)} 超過`
  } else {
    text += ' ／ 上限額を試算すると残り枠が表示されます'
  }
  $('ledger-summary').textContent = text
  const warn = $('ledger-warnings')
  warn.replaceChildren()
  const add = (msg: string) => {
    const p = document.createElement('p')
    p.className = 'warn'
    p.textContent = msg
    warn.append(p)
  }
  if (s.over) add('寄附累計が上限額の目安を超えています。超過分は自己負担になる可能性があります。')
  if (s.oneStopOverLimit) add('ワンストップ特例の対象は寄附先が1年に5自治体までです。6自治体以上の場合は確定申告が必要です。')
  if (s.otherYearCount > 0) add(`${TARGET_YEAR}年以外の寄附が${s.otherYearCount}件あります（累計には含めていません）。`)
}

function updateDeadline(): void {
  const days = daysUntilDeadline(new Date())
  const el = $('deadline')
  if (days === null) {
    el.textContent = `このツールは${TARGET_YEAR}年分の寄附を対象としています。`
  } else if (days === 0) {
    el.textContent = `${TARGET_YEAR}年分の寄附は本日が最終日です（決済・入金の受付時刻は自治体・決済方法により異なります）。`
  } else {
    el.textContent = `${TARGET_YEAR}年分の寄附は12月31日まで（あと${days}日）。年末は決済・入金の反映が遅れることがあるため余裕をもって手続きしてください。`
  }
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

$('sim-form').addEventListener('submit', (ev) => {
  ev.preventDefault()
  recalc()
})

$('donation-form').addEventListener('submit', (ev) => {
  ev.preventDefault()
  const amount = parseYenText($<HTMLInputElement>('d-amount').value)
  const draft = {
    date: $<HTMLInputElement>('d-date').value,
    municipality: $<HTMLInputElement>('d-muni').value.trim(),
    amountYen: amount === null ? NaN : amount,
    method: $<HTMLSelectElement>('d-method').value as DonationMethod,
  }
  const errors = validateDonation(draft)
  setErrors($('donation-errors'), errors)
  if (errors.length > 0) return
  const entry: Donation = { id: newId(), ...draft, documentsDone: false }
  state.ledger.push(entry)
  persist()
  $<HTMLInputElement>('d-muni').value = ''
  $<HTMLInputElement>('d-amount').value = ''
  renderLedger()
})

$('export-result-csv').addEventListener('click', () => {
  if (!lastResult) return
  download(csvBlob(buildResultCsv(lastResult, state.input.salaryYen)), csvFileName('result'))
})
$('export-ledger-csv').addEventListener('click', () => download(csvBlob(buildLedgerCsv(state.ledger)), csvFileName('ledger')))
$('export-json').addEventListener('click', () => download(dataToJsonBlob(state), jsonFileName()))
$('import-json').addEventListener('click', () => $<HTMLInputElement>('import-file').click())
$<HTMLInputElement>('import-file').addEventListener('change', async (ev) => {
  const file = (ev.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    if (file.size > 5_000_000) throw new Error('ファイルが大きすぎます（5MB以下にしてください）。')
    const data = parseAppData(await file.text())
    const errs = validateTaxInput(data.input)
    if (errs.length > 0) throw new Error(errs.join(' '))
    for (const e of data.ledger) {
      const le = validateDonation(e)
      if (le.length > 0) throw new Error(`寄附台帳に不正なデータがあります（${e.municipality.slice(0, 10)}）: ${le.join(' ')}`)
    }
    state = data
    fillForm(state.input)
    persist()
    setErrors($('import-errors'), [])
    recalc()
  } catch (e) {
    setErrors($('import-errors'), [e instanceof Error ? e.message : 'インポートに失敗しました。'])
  } finally {
    ;(ev.target as HTMLInputElement).value = ''
  }
})

fillForm(state.input)
{
  const now = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  $<HTMLInputElement>('d-date').value =
    now.getFullYear() === TARGET_YEAR
      ? `${TARGET_YEAR}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
      : `${TARGET_YEAR}-12-01`
}
updateDeadline()
recalc()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 登録失敗（非HTTPS等）でも通常動作は継続する
    })
  })
}
