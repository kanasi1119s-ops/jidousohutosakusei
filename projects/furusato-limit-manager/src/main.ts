import './style.css'
import { calcLimit, validateLimitInput, SELF_PAY_YEN, type LimitInput, type SpouseType } from './calc'
import { SOURCE_NOTE } from './thresholds'
import {
  ONESTOP_MAX_MUNICIPALITIES,
  daysUntilYearEnd,
  newId,
  parseYen,
  summarize,
  validateDonation,
  type Donation,
  type Method,
} from './donations'
import { loadData, saveData, dataToJsonBlob, jsonDownloadFileName, parseAppData, ymd, type AppData } from './storage'
import { buildDonationsCsvBlob, csvDownloadFileName } from './csv'

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

app.innerHTML = `
  <h1>ふるさと納税 上限額ミニ管理</h1>
  <p class="subtitle">控除上限額の目安を試算し、寄附済み額・残り枠・ワンストップ特例の自治体数を管理します。</p>
  <div>
    <span class="badge">登録不要</span>
    <span class="badge">入力データは外部送信されません</span>
    <span class="badge">オフラインでも利用可能</span>
  </div>

  <form id="limit-form" novalidate>
    <h2>① 控除上限額の目安（給与所得者）</h2>
    <div class="grid">
      <div class="field"><label for="salary">給与収入（年額・円）<span class="hint">源泉徴収票の「支払金額」。見込みでも可</span></label>
        <input id="salary" type="text" inputmode="numeric" /></div>
      <div class="field"><label for="si">社会保険料（年額・円）<span class="hint">空欄なら収入の15%で概算</span></label>
        <input id="si" type="text" inputmode="numeric" /></div>
      <div class="field"><label for="spouse">配偶者</label>
        <select id="spouse">
          <option value="none">いない</option>
          <option value="eligible">いる（配偶者控除の対象：配偶者の所得58万円以下）</option>
          <option value="ineligible">いる（配偶者控除の対象外）</option>
        </select></div>
      <div class="field"><label for="other">その他の所得控除（円）<span class="hint">iDeCo・生命保険料控除・医療費控除など</span></label>
        <input id="other" type="text" inputmode="numeric" /></div>
      <div class="field"><label for="d1618">扶養親族 16〜18歳（人）</label><input id="d1618" type="number" min="0" max="20" step="1" /></div>
      <div class="field"><label for="d1922">扶養親族 19〜22歳（人）</label><input id="d1922" type="number" min="0" max="20" step="1" /></div>
      <div class="field"><label for="d2369">扶養親族 23〜69歳（人）</label><input id="d2369" type="number" min="0" max="20" step="1" /></div>
      <div class="field"><label for="d70">扶養親族 70歳以上（人）</label><input id="d70" type="number" min="0" max="20" step="1" /></div>
    </div>
    <div class="errors" id="limit-errors" role="alert"></div>
    <div class="actions"><button type="submit">上限額を試算する</button></div>
  </form>

  <section id="result" class="hidden">
    <h2>試算結果</h2>
    <p class="big" id="limit-yen"></p>
    <p class="notes" id="limit-note"></p>
    <dl class="kv" id="breakdown"></dl>
  </section>

  <section id="manage" class="hidden">
    <h2>② 寄附の記録と残り枠</h2>
    <p id="deadline"></p>
    <div class="bar" aria-hidden="true"><div id="bar-fill" style="width:0%"></div></div>
    <dl class="kv" id="summary"></dl>
    <div id="manage-warn"></div>
    <form id="donation-form" novalidate>
      <div class="grid">
        <div class="field"><label for="dn-date">寄附日</label><input id="dn-date" type="date" /></div>
        <div class="field"><label for="dn-name">自治体名</label><input id="dn-name" type="text" maxlength="50" /></div>
        <div class="field"><label for="dn-amount">寄附額（円）</label><input id="dn-amount" type="text" inputmode="numeric" /></div>
        <div class="field"><label for="dn-method">申請方法</label>
          <select id="dn-method"><option value="onestop">ワンストップ特例</option><option value="kakutei">確定申告</option></select></div>
      </div>
      <div class="errors" id="dn-errors" role="alert"></div>
      <div class="actions"><button type="submit" id="dn-add">寄附を記録する</button></div>
    </form>
    <div class="table-wrap">
      <table><thead><tr><th>寄附日</th><th>自治体</th><th>寄附額</th><th>申請方法</th><th></th></tr></thead>
        <tbody id="dn-body"></tbody></table>
    </div>
  </section>

  <section>
    <h2>データの保存・バックアップ</h2>
    <p class="notes">データはこのブラウザの中にだけ保存されます。ブラウザの履歴・サイトデータを消すと失われるため、JSONでバックアップしてください。</p>
    <div class="actions">
      <button type="button" class="secondary" id="export-json">データをエクスポート(JSON)</button>
      <button type="button" class="secondary" id="import-json">データをインポート(JSON)</button>
      <input type="file" id="import-file" accept="application/json,.json" class="hidden" />
      <button type="button" class="secondary" id="export-csv">寄附一覧をCSVでダウンロード</button>
    </div>
    <div class="errors" id="io-msg" role="status"></div>
  </section>

  <section>
    <h2>ご利用にあたって</h2>
    <p class="notes" id="source-note"></p>
    <p class="notes">本ツールは一般的な試算であり、税務・法律上の助言ではありません。寄附の記録は自己管理用のメモです。ワンストップ特例は寄附先が5自治体以内で、確定申告や住民税申告が不要な方のみ利用できます。年の途中で医療費控除などの確定申告をする場合は、ワンストップ特例が無効となり、寄附をすべて確定申告に記載する必要があります。</p>
    <p class="notes">プライバシー: 入力内容はお使いのブラウザ内にのみ保存し、外部へ送信しません（アクセス解析・外部フォントも使用していません）。</p>
  </section>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
$('source-note').textContent = SOURCE_NOTE

let data: AppData = loadData()
const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`

function fillInputs(i: LimitInput) {
  $<HTMLInputElement>('salary').value = String(i.salaryYen)
  $<HTMLInputElement>('si').value = i.socialInsuranceYen === null ? '' : String(i.socialInsuranceYen)
  $<HTMLSelectElement>('spouse').value = i.spouse
  $<HTMLInputElement>('other').value = String(i.otherDeductionsYen)
  $<HTMLInputElement>('d1618').value = String(i.dependents16to18)
  $<HTMLInputElement>('d1922').value = String(i.dependents19to22)
  $<HTMLInputElement>('d2369').value = String(i.dependents23to69)
  $<HTMLInputElement>('d70').value = String(i.dependents70plus)
}

function readInputs(): LimitInput {
  const siText = $<HTMLInputElement>('si').value.trim()
  const otherText = $<HTMLInputElement>('other').value.trim()
  return {
    salaryYen: parseYen($<HTMLInputElement>('salary').value),
    socialInsuranceYen: siText === '' ? null : parseYen(siText),
    spouse: $<HTMLSelectElement>('spouse').value as SpouseType,
    otherDeductionsYen: otherText === '' ? 0 : parseYen(otherText),
    dependents16to18: Number($<HTMLInputElement>('d1618').value || 0),
    dependents19to22: Number($<HTMLInputElement>('d1922').value || 0),
    dependents23to69: Number($<HTMLInputElement>('d2369').value || 0),
    dependents70plus: Number($<HTMLInputElement>('d70').value || 0),
  }
}

function addKv(dl: HTMLElement, label: string, value: string) {
  const dt = document.createElement('dt')
  dt.textContent = label
  const dd = document.createElement('dd')
  dd.textContent = value
  dl.append(dt, dd)
}

let currentLimit: number | null = null

function renderResult() {
  const r = calcLimit(data.input)
  currentLimit = r.limitYen
  $('result').classList.remove('hidden')
  $('limit-yen').textContent = `控除上限額の目安: ${yen(r.limitYen)}`
  $('limit-note').textContent =
    r.limitYen === 0
      ? '住民税の所得割が発生しない水準のため、控除上限額は0円と試算されました。'
      : `安全側に見る場合は約${yen(r.safeLimitYen)}（目安の90%）。自己負担は${yen(SELF_PAY_YEN)}です。`
  const dl = $('breakdown')
  dl.replaceChildren()
  addKv(dl, '給与所得', yen(r.salaryIncomeYen))
  addKv(dl, '社会保険料（概算含む）', yen(r.socialInsuranceYen))
  addKv(dl, '所得税の課税所得', yen(r.incomeTaxTaxableYen))
  addKv(dl, '所得税の限界税率', `${Math.round(r.incomeTaxMarginalRate * 100)}%`)
  addKv(dl, '住民税の課税所得', yen(r.residentTaxTaxableYen))
  addKv(dl, '住民税所得割額（調整控除後）', yen(r.residentTaxIncomeLevyYen))
  $('manage').classList.remove('hidden')
  renderManage()
}

function methodLabel(m: Method) {
  return m === 'onestop' ? 'ワンストップ特例' : '確定申告'
}

function renderManage() {
  if (currentLimit === null) return
  const now = new Date()
  const year = now.getFullYear()
  const s = summarize(data.donations, currentLimit, year)
  const left = daysUntilYearEnd(now)
  $('deadline').textContent =
    left > 0
      ? `${year}年分の寄附は12月31日までに決済が完了したものが対象です（あと${left}日）。`
      : `本日が${year}年分の寄附の最終日です。決済完了が12月31日中であることを確認してください。`
  const fill = $('bar-fill')
  fill.style.width = `${Math.min(100, Math.round(s.usedRatio * 100))}%`
  fill.classList.toggle('over', s.remainingYen < 0)
  const dl = $('summary')
  dl.replaceChildren()
  addKv(dl, `${year}年の寄附済み額`, yen(s.totalYen))
  addKv(dl, s.remainingYen >= 0 ? '残り枠（目安）' : '上限超過額', yen(Math.abs(s.remainingYen)))
  addKv(dl, 'ワンストップ特例の自治体数', `${s.onestopMunicipalities} / ${ONESTOP_MAX_MUNICIPALITIES}`)
  const warn = $('manage-warn')
  warn.replaceChildren()
  const addWarn = (t: string) => {
    const d = document.createElement('div')
    d.className = 'warn'
    d.textContent = t
    warn.append(d)
  }
  if (s.remainingYen < 0) addWarn('寄附額が上限の目安を超えています。超えた分は自己負担になる可能性があります。')
  if (s.onestopOverLimit)
    addWarn('ワンストップ特例の寄附先が5自治体を超えています。確定申告が必要になります（その場合は全寄附を申告）。')

  const otherYear = data.donations.filter((d) => !d.date.startsWith(`${year}-`)).length
  if (otherYear > 0) addWarn(`${year}年以外の記録が${otherYear}件あります（上の集計には含まれません）。`)

  const body = $('dn-body')
  body.replaceChildren()
  for (const d of [...data.donations].sort((a, b) => b.date.localeCompare(a.date))) {
    const tr = document.createElement('tr')
    for (const text of [d.date, d.municipality, yen(d.amountYen), methodLabel(d.method)]) {
      const td = document.createElement('td')
      td.textContent = text
      tr.append(td)
    }
    const td = document.createElement('td')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'danger'
    btn.textContent = '削除'
    btn.addEventListener('click', () => {
      data.donations = data.donations.filter((x) => x.id !== d.id)
      saveData(data)
      renderManage()
    })
    td.append(btn)
    tr.append(td)
    body.append(tr)
  }
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

$('limit-form').addEventListener('submit', (e) => {
  e.preventDefault()
  const input = readInputs()
  const errors = validateLimitInput(input)
  $('limit-errors').textContent = errors.join(' ')
  if (errors.length > 0) return
  data.input = input
  saveData(data)
  renderResult()
})

$('donation-form').addEventListener('submit', (e) => {
  e.preventDefault()
  const d: Omit<Donation, 'id'> = {
    date: $<HTMLInputElement>('dn-date').value,
    municipality: $<HTMLInputElement>('dn-name').value.trim(),
    amountYen: parseYen($<HTMLInputElement>('dn-amount').value),
    method: $<HTMLSelectElement>('dn-method').value as Method,
  }
  const errors = validateDonation(d)
  $('dn-errors').textContent = errors.join(' ')
  if (errors.length > 0) return
  data.donations.push({ id: newId(), ...d })
  saveData(data)
  $<HTMLInputElement>('dn-name').value = ''
  $<HTMLInputElement>('dn-amount').value = ''
  renderManage()
})

$('export-json').addEventListener('click', () => {
  download(dataToJsonBlob(data), jsonDownloadFileName())
  $('io-msg').textContent = ''
})
$('export-csv').addEventListener('click', () => download(buildDonationsCsvBlob(data.donations), csvDownloadFileName()))
$('import-json').addEventListener('click', () => $<HTMLInputElement>('import-file').click())
$('import-file').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    input.value = ''
    data = parseAppData(text)
    saveData(data)
    fillInputs(data.input)
    renderResult()
    $('io-msg').textContent = `インポートしました（寄附${data.donations.length}件）。`
  } catch (err) {
    input.value = ''
    $('io-msg').textContent =
      err instanceof SyntaxError
        ? 'ファイルがJSONとして読み込めませんでした。エクスポートしたファイルを選んでください。'
        : err instanceof Error
          ? err.message
          : 'インポートに失敗しました。'
  }
})

$<HTMLInputElement>('dn-date').value = ymd(new Date())
fillInputs(data.input)
renderResult()

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
