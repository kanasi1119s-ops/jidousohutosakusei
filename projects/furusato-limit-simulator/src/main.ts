import './style.css'
import { calculateLimit, DEFAULT_INPUT, parseYenText, validateInput, type LimitInput, type LimitResult } from './calc'
import {
  daysUntil,
  newId,
  ONESTOP_DEADLINE,
  ONESTOP_MAX_MUNICIPALITIES,
  summarize,
  TARGET_YEAR,
  validateDonation,
  YEAR_END_DEADLINE,
} from './donations'
import { buildDonationsCsv, csvBlob, csvFileName, dateStamp } from './csv'
import { jsonFileName, loadState, parseStateJsonText, saveState, stateJsonBlob, type AppState } from './storage'

const yen = (n: number) => n.toLocaleString('ja-JP') + '円'
let state: AppState = loadState()
let lastResult: LimitResult | null = null

const app = document.getElementById('app')!
app.innerHTML = `
  <h1>ふるさと納税 上限額シミュレーター</h1>
  <p class="subtitle">${TARGET_YEAR}年分（給与所得者向けの簡易試算）</p>
  <span class="badge">登録不要</span><span class="badge">入力データは端末内のみ</span><span class="badge">オフライン対応</span>

  <section class="card" id="deadline-card" aria-live="polite"></section>

  <form class="card" id="form" novalidate>
    <h2>1. 控除上限額の目安を調べる</h2>
    <div class="grid">
      <div class="field"><label for="salaryYen">給与収入（年額・額面）<span class="hint">源泉徴収票の「支払金額」</span></label>
        <input id="salaryYen" type="text" inputmode="numeric" autocomplete="off"></div>
      <div class="field"><label for="socialInsuranceYen">社会保険料（年額）<span class="hint">空欄なら給与収入の15%で概算</span></label>
        <input id="socialInsuranceYen" type="text" inputmode="numeric" autocomplete="off" placeholder="空欄で自動概算"></div>
      <div class="field check"><input id="hasSpouse" type="checkbox"><label for="hasSpouse">配偶者控除の対象となる配偶者がいる<span class="hint">（配偶者の給与収入が123万円以下の場合）</span></label></div>
      <div class="field"><label for="dependentsGeneral">一般の扶養親族（人）<span class="hint">16〜18歳・23〜69歳</span></label>
        <input id="dependentsGeneral" type="number" min="0" max="20" step="1"></div>
      <div class="field"><label for="dependentsSpecific">特定扶養親族（人）<span class="hint">19〜22歳</span></label>
        <input id="dependentsSpecific" type="number" min="0" max="20" step="1"></div>
      <div class="field"><label for="dependentsElderly">老人扶養親族（人）<span class="hint">70歳以上</span></label>
        <input id="dependentsElderly" type="number" min="0" max="20" step="1"></div>
      <div class="field"><label for="otherDeductionsYen">その他の所得控除（合計）<span class="hint">医療費控除・生命保険料控除・iDeCoなど</span></label>
        <input id="otherDeductionsYen" type="text" inputmode="numeric" autocomplete="off"></div>
      <div class="field"><label for="residentTaxCreditYen">住民税の税額控除<span class="hint">住宅ローン控除の住民税分など</span></label>
        <input id="residentTaxCreditYen" type="text" inputmode="numeric" autocomplete="off"></div>
    </div>
    <div class="errors" id="errors" role="alert"></div>
    <div class="row"><button type="submit">試算する</button></div>
  </form>

  <section class="card" id="result" aria-live="polite"></section>

  <section class="card" id="tracker">
    <h2>2. 寄附を記録して残り枠を確認する</h2>
    <form id="donation-form" novalidate>
      <div class="grid">
        <div class="field"><label for="d-date">寄附日（決済日）</label><input id="d-date" type="date"></div>
        <div class="field"><label for="d-name">自治体名</label><input id="d-name" type="text" maxlength="60" autocomplete="off"></div>
        <div class="field"><label for="d-amount">寄附額（円）</label><input id="d-amount" type="text" inputmode="numeric" autocomplete="off"></div>
        <div class="field"><label for="d-note">メモ（返礼品など・任意）</label><input id="d-note" type="text" maxlength="200" autocomplete="off"></div>
      </div>
      <div class="errors" id="d-errors" role="alert"></div>
      <div class="row"><button type="submit" id="d-add">寄附を追加</button></div>
    </form>
    <div id="summary"></div>
    <div class="table-wrap"><table id="donation-table" aria-label="寄附の記録"><thead><tr>
      <th>寄附日</th><th>自治体</th><th>金額</th><th>メモ</th><th>申請書送付</th><th></th></tr></thead><tbody id="donation-body"></tbody></table></div>
  </section>

  <section class="card">
    <h2>3. データの保存・バックアップ</h2>
    <p class="hint">データはこのブラウザ内にのみ保存されます。端末の変更やブラウザのデータ削除に備え、JSONでバックアップできます。</p>
    <div class="row">
      <button type="button" class="secondary" id="export-csv">寄附記録をCSVで保存</button>
      <button type="button" class="secondary" id="export-json">バックアップ(JSON)を保存</button>
      <label class="btn secondary" for="import-json" style="font-weight:400">バックアップを読み込む</label>
      <input id="import-json" type="file" accept="application/json,.json" class="hidden">
      <button type="button" class="secondary" id="clear-data">全データを削除</button>
    </div>
    <div class="errors" id="io-errors" role="alert"></div>
    <div id="io-ok"></div>
  </section>

  <footer>
    <details><summary>計算方法と前提</summary>
      <p class="disclaimer">控除上限額 ≒ 住民税の所得割額 × 20% ÷（90% − 所得税の限界税率 × 1.021）+ 2,000円 で算出しています。
      給与所得控除・基礎控除は令和7年度税制改正後の区分（令和7・8年分）を用い、社会保険料は未入力なら給与収入の15%で概算、
      調整控除は人的控除差額の簡易値で計算しています。ひとり親・寡婦・障害者控除、配偶者特別控除、副業・事業・年金など給与以外の所得、
      退職・転職、住民税の均等割・自治体独自の取扱いには対応していません。</p></details>
    <p class="disclaimer">本ツールの結果はあくまで一般的な試算（目安）であり、実際の控除額を保証するものではなく、税理士等の専門家による助言に代わるものでもありません。
    正確な上限額は、お住まいの自治体・寄附先自治体、または総務省ふるさと納税ポータルサイト等の公的な案内でご確認ください。
    ワンストップ特例の期限・要件、決済日の扱いは自治体や決済方法により異なります（基準日: 2026年12月3日時点の一般的な案内）。</p>
    <p class="disclaimer">このサイトは入力内容を外部に送信しません（アクセス解析・外部通信なし）。</p>
  </footer>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

// ---------- フォーム入出力 ----------
const intFields = ['dependentsGeneral', 'dependentsSpecific', 'dependentsElderly'] as const

function fillForm(i: LimitInput): void {
  $<HTMLInputElement>('salaryYen').value = String(i.salaryYen)
  $<HTMLInputElement>('socialInsuranceYen').value = i.socialInsuranceYen === null ? '' : String(i.socialInsuranceYen)
  $<HTMLInputElement>('otherDeductionsYen').value = String(i.otherDeductionsYen)
  $<HTMLInputElement>('residentTaxCreditYen').value = String(i.residentTaxCreditYen)
  $<HTMLInputElement>('hasSpouse').checked = i.hasSpouse
  for (const f of intFields) $<HTMLInputElement>(f).value = String(i[f])
}

function readForm(): { input: LimitInput; errors: string[] } {
  const errors: string[] = []
  const get = (id: string, label: string, emptyAs: number | null): number | null => {
    const v = parseYenText($<HTMLInputElement>(id).value)
    if (v === null) return emptyAs
    if (Number.isNaN(v)) {
      errors.push(`${label}は数字で入力してください。`)
      return emptyAs
    }
    return v
  }
  const input: LimitInput = {
    salaryYen: get('salaryYen', '給与収入', 0) ?? 0,
    socialInsuranceYen: get('socialInsuranceYen', '社会保険料', null),
    hasSpouse: $<HTMLInputElement>('hasSpouse').checked,
    dependentsGeneral: Number($<HTMLInputElement>('dependentsGeneral').value || 0),
    dependentsSpecific: Number($<HTMLInputElement>('dependentsSpecific').value || 0),
    dependentsElderly: Number($<HTMLInputElement>('dependentsElderly').value || 0),
    otherDeductionsYen: get('otherDeductionsYen', 'その他の所得控除', 0) ?? 0,
    residentTaxCreditYen: get('residentTaxCreditYen', '住民税の税額控除', 0) ?? 0,
  }
  errors.push(...validateInput(input))
  return { input, errors }
}

function persist(): void {
  saveState(state)
}

// ---------- 描画 ----------
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (text !== undefined) e.textContent = text
  if (cls) e.className = cls
  return e
}

function renderDeadline(): void {
  const box = $('deadline-card')
  box.replaceChildren()
  const now = new Date()
  const toEnd = daysUntil(now, YEAR_END_DEADLINE)
  const toOne = daysUntil(now, ONESTOP_DEADLINE)
  box.append(el('h2', `${TARGET_YEAR}年分の期限`))
  const p1 = el('p', toEnd >= 0 ? `寄附の年内決済まであと ${toEnd} 日（${YEAR_END_DEADLINE}）。` : `${TARGET_YEAR}年分の寄附の受付期限（${YEAR_END_DEADLINE}）は過ぎています。`)
  const p2 = el(
    'p',
    toOne >= 0
      ? `ワンストップ特例の申請書は ${ONESTOP_DEADLINE} までに自治体へ必着の目安（あと ${toOne} 日。自治体により異なります）。`
      : `ワンストップ特例の申請期限の目安（${ONESTOP_DEADLINE}）は過ぎています。確定申告での申告をご検討ください。`,
  )
  box.append(p1, p2)
  if (toEnd < 0) box.append(el('p', '※ 翌年分の制度・金額が公表され次第、本サイトを更新する予定です。', 'hint'))
}

function renderResult(): void {
  const box = $('result')
  box.replaceChildren()
  if (!lastResult) return
  const r = lastResult
  box.append(el('h2', '試算結果（目安）'))
  const main = el('div', undefined, 'result-main')
  if (r.limitYen <= 0) {
    main.append(el('div', '控除上限額の目安: 0円', 'big'), el('div', '住民税の所得割額が0円のため、控除の対象となる上限がありません。', 'sub'))
  } else {
    const big = el('div', yen(r.limitYen), 'big')
    big.id = 'limit-value'
    main.append(el('div', '控除上限額の目安', 'sub'), big)
    const safe = el('div', `余裕を見た目安: ${yen(r.safeLimitYen)}（上限の90%）`, 'sub')
    safe.id = 'safe-value'
    main.append(safe)
  }
  box.append(main)
  const dl = el('dl', undefined, 'breakdown')
  const rows: [string, string][] = [
    ['給与所得', yen(r.salaryIncomeYen)],
    ['社会保険料（概算含む）', yen(r.socialInsuranceYen)],
    ['所得税の課税所得', yen(r.incomeTaxTaxableYen)],
    ['所得税の税率', `${Math.round(r.incomeTaxRate * 100)}%`],
    ['住民税の課税所得', yen(r.residentTaxTaxableYen)],
    ['調整控除', yen(r.adjustmentDeductionYen)],
    ['住民税の所得割額', yen(r.residentTaxIncomePortionYen)],
    ['自己負担額', yen(r.selfPaymentYen)],
  ]
  for (const [k, v] of rows) {
    dl.append(el('dt', k), el('dd', v))
  }
  box.append(dl)
  box.append(el('p', '上限額の範囲内なら、寄附額から自己負担2,000円を除いた額が所得税・住民税から控除される仕組みです（要手続き）。', 'disclaimer'))
}

function renderTracker(): void {
  const limit = lastResult && lastResult.limitYen > 0 ? lastResult.limitYen : null
  const s = summarize(state.donations, limit)
  const sum = $('summary')
  sum.replaceChildren()
  const line = el('p', `${TARGET_YEAR}年分の寄附合計: ${yen(s.totalYen)}（${s.municipalityCount}自治体）`)
  line.id = 'donation-total'
  sum.append(line)
  if (s.remainingYen !== null) {
    const msg = s.overLimit
      ? `上限の目安を ${yen(-s.remainingYen)} 超えています。超えた分は控除されず自己負担になります。`
      : `上限の目安まで残り ${yen(s.remainingYen)}`
    const a = el('div', msg, s.overLimit ? 'alert danger' : 'alert ok')
    a.id = 'remaining'
    sum.append(a)
  } else {
    sum.append(el('p', '上方の「試算する」で上限額を求めると、残り枠を表示できます。', 'hint'))
  }
  if (s.exceedsOneStop) {
    sum.append(el('div', `寄附先が${ONESTOP_MAX_MUNICIPALITIES}自治体を超えているため、ワンストップ特例は使えません。確定申告（${TARGET_YEAR + 1}年）が必要です。`, 'alert danger'))
  } else if (s.municipalityCount > 0) {
    sum.append(el('div', `ワンストップ特例（寄附先${ONESTOP_MAX_MUNICIPALITIES}自治体まで）: 申請書が未送付の自治体は ${s.oneStopPendingCount} 件です。確定申告をする方は不要です。`, 'alert'))
  }
  if (s.otherYearCount > 0) {
    sum.append(el('p', `※ ${TARGET_YEAR}年以外の日付の記録が ${s.otherYearCount} 件あり、集計から除外しています。`, 'hint'))
  }

  const body = $('donation-body')
  body.replaceChildren()
  const sorted = [...state.donations].sort((a, b) => a.date.localeCompare(b.date))
  for (const d of sorted) {
    const tr = el('tr')
    tr.append(el('td', d.date), el('td', d.municipality), el('td', yen(d.amountYen)), el('td', d.note))
    const tdChk = el('td')
    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.checked = d.oneStopSent
    cb.setAttribute('aria-label', `${d.municipality} のワンストップ申請書送付済み`)
    cb.addEventListener('change', () => {
      d.oneStopSent = cb.checked
      persist()
      renderTracker()
    })
    tdChk.append(cb)
    const tdDel = el('td')
    const del = el('button', '削除', 'secondary small')
    del.type = 'button'
    del.addEventListener('click', () => {
      state.donations = state.donations.filter((x) => x.id !== d.id)
      persist()
      renderTracker()
    })
    tdDel.append(del)
    tr.append(tdChk, tdDel)
    body.append(tr)
  }
}

function recalc(showErrors: boolean): void {
  const { input, errors } = readForm()
  $('errors').textContent = showErrors ? errors.join(' ') : ''
  if (errors.length > 0) return
  state.input = input
  lastResult = calculateLimit(input)
  persist()
  renderResult()
  renderTracker()
}

// ---------- イベント ----------
$('form').addEventListener('submit', (e) => {
  e.preventDefault()
  recalc(true)
})

$('donation-form').addEventListener('submit', (e) => {
  e.preventDefault()
  const date = $<HTMLInputElement>('d-date').value
  const municipality = $<HTMLInputElement>('d-name').value.trim()
  const rawAmount = parseYenText($<HTMLInputElement>('d-amount').value)
  const amountYen = rawAmount === null || Number.isNaN(rawAmount) ? NaN : rawAmount
  const errors = validateDonation({ date, municipality, amountYen })
  $('d-errors').textContent = errors.join(' ')
  if (errors.length > 0) return
  state.donations.push({ id: newId(), date, municipality, amountYen, note: $<HTMLInputElement>('d-note').value.trim(), oneStopSent: false })
  persist()
  $<HTMLInputElement>('d-name').value = ''
  $<HTMLInputElement>('d-amount').value = ''
  $<HTMLInputElement>('d-note').value = ''
  renderTracker()
})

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

$('export-csv').addEventListener('click', () => {
  download(csvBlob(buildDonationsCsv(state.donations, lastResult)), csvFileName())
})
$('export-json').addEventListener('click', () => {
  recalcSilently()
  download(stateJsonBlob(state), jsonFileName())
})
$('import-json').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  $('io-errors').textContent = ''
  $('io-ok').replaceChildren()
  if (!file) return
  try {
    if (file.size > 5_000_000) throw new Error('ファイルが大きすぎます（5MBまで）。')
    state = parseStateJsonText(await file.text())
    persist()
    fillForm(state.input)
    recalc(true)
    $('io-ok').append(el('div', `読み込みました（寄附記録 ${state.donations.length} 件）。`, 'alert ok'))
  } catch (err) {
    $('io-errors').textContent = err instanceof Error ? err.message : '読み込みに失敗しました。'
  } finally {
    input.value = ''
  }
})
$('clear-data').addEventListener('click', () => {
  if (!window.confirm('入力内容と寄附記録をすべて削除します。よろしいですか？（元に戻せません）')) return
  state = { input: { ...DEFAULT_INPUT }, donations: [] }
  lastResult = null
  persist()
  fillForm(state.input)
  renderResult()
  renderTracker()
})

function recalcSilently(): void {
  const { input, errors } = readForm()
  if (errors.length === 0) state.input = input
}

// ---------- 初期化 ----------
fillForm(state.input)
$<HTMLInputElement>('d-date').value = dateStamp()
renderDeadline()
recalc(false)

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
