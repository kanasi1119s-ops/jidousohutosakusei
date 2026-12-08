import './style.css'
import { simulate, validateInput, referenceTable, DEFAULT_INPUT, type SimulatorInput } from './calc'
import { SOURCE_NOTE, AS_OF } from './thresholds'
import { loadInput, saveInput, inputToJsonBlob, parseInputFromJsonText } from './storage'
import { buildResultsCsvBlob, csvDownloadFileName } from './csv'
import { parseNumberText } from './parse'

const app = document.getElementById('app')
if (!app) throw new Error('#app 要素が見つかりません')

app.innerHTML = `
  <h1>ふるさと納税上限額シミュレーター</h1>
  <p class="subtitle">年収と家族構成から、自己負担2,000円で済む寄附額の上限の目安を試算します（給与所得者向け）。</p>
  <div>
    <span class="privacy-badge">登録不要</span>
    <span class="privacy-badge">入力データは外部送信されません</span>
    <span class="privacy-badge">オフラインでも利用可能</span>
  </div>
  <form id="sim-form" novalidate>
    <div class="field">
      <label for="salaryYen">給与収入（年間・額面。「500万」「5,000,000」のように入力可）</label>
      <input type="text" inputmode="numeric" id="salaryYen" name="salaryYen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="socialInsuranceYen">社会保険料（円・空欄なら年収の15%で概算）</label>
      <input type="text" inputmode="numeric" id="socialInsuranceYen" name="socialInsuranceYen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="otherDeductionsYen">その他の所得控除の合計（円・生命保険料控除や医療費控除など、なければ0）</label>
      <input type="text" inputmode="numeric" id="otherDeductionsYen" name="otherDeductionsYen" autocomplete="off" />
    </div>
    <div class="field">
      <label for="spouse">配偶者</label>
      <select id="spouse" name="spouse">
        <option value="none">配偶者控除の対象となる配偶者はいない</option>
        <option value="deduct">配偶者控除の対象となる配偶者がいる（配偶者の給与収入が約160万円以下）</option>
      </select>
    </div>
    <div class="field">
      <label for="dependentsGeneral">一般の扶養親族の人数（16〜18歳・23〜69歳）</label>
      <input type="text" inputmode="numeric" id="dependentsGeneral" name="dependentsGeneral" autocomplete="off" />
    </div>
    <div class="field">
      <label for="dependentsSpecial">特定扶養親族の人数（19〜22歳）</label>
      <input type="text" inputmode="numeric" id="dependentsSpecial" name="dependentsSpecial" autocomplete="off" />
    </div>
    <div class="field">
      <label for="dependentsElderly">老人扶養親族の人数（70歳以上）</label>
      <input type="text" inputmode="numeric" id="dependentsElderly" name="dependentsElderly" autocomplete="off" />
    </div>
    <div class="field">
      <label for="donatedYen">今年すでに寄附した額（円）</label>
      <input type="text" inputmode="numeric" id="donatedYen" name="donatedYen" autocomplete="off" />
    </div>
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
    <p>控除上限額の目安（自己負担2,000円）</p>
    <p class="result-main" id="limit"></p>
    <p id="safe"></p>
    <p id="remaining"></p>
    <p id="warning" class="status-over"></p>
    <p class="hint" id="detail"></p>
    <h3>参考: 同じ家族構成で年収だけ変えた場合</h3>
    <table>
      <thead><tr><th>給与収入</th><th>上限額の目安</th></tr></thead>
      <tbody id="ref-body"></tbody>
    </table>
  </div>
  <div class="disclaimer">
    <strong>免責事項:</strong>
    本ツールは一般的な試算を簡易に行うものであり、税務上の助言に代わるものではありません。
    給与所得のみの方を想定しており、住宅ローン控除・医療費控除（確定申告が必要な場合）・副収入・年の途中の転職や退職・
    配偶者特別控除などは考慮していません。実際の上限額は前年の所得や各種控除により変わります。
    ${SOURCE_NOTE}
    正確な額は、お住まいの市区町村の公表情報や税理士・自治体窓口でご確認ください。
  </div>
  <footer>入力データはこの端末のブラウザ内にのみ保存されます（サーバーへの送信は行いません）。基準日: ${AS_OF}</footer>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const form = $<HTMLFormElement>('sim-form')
const errorsEl = $<HTMLDivElement>('errors')
const summaryEl = $<HTMLDivElement>('summary')
const importFile = $<HTMLInputElement>('import-file')

let last: { input: SimulatorInput; result: ReturnType<typeof simulate> } | null = null

const NUM_FIELDS = [
  'salaryYen',
  'otherDeductionsYen',
  'dependentsGeneral',
  'dependentsSpecial',
  'dependentsElderly',
  'donatedYen',
] as const

function readFormInput(): SimulatorInput {
  const val = (n: string) => (form.elements.namedItem(n) as HTMLInputElement).value
  const num = (n: string) => {
    const t = val(n).trim()
    return t === '' ? 0 : parseNumberText(t)
  }
  const si = val('socialInsuranceYen').trim()
  return {
    salaryYen: num('salaryYen'),
    socialInsuranceYen: si === '' ? null : parseNumberText(si),
    otherDeductionsYen: num('otherDeductionsYen'),
    spouse: val('spouse') === 'deduct' ? 'deduct' : 'none',
    dependentsGeneral: num('dependentsGeneral'),
    dependentsSpecial: num('dependentsSpecial'),
    dependentsElderly: num('dependentsElderly'),
    donatedYen: num('donatedYen'),
  }
}

function fillForm(input: SimulatorInput): void {
  const set = (n: string, v: string) => ((form.elements.namedItem(n) as HTMLInputElement).value = v)
  for (const k of NUM_FIELDS) set(k, String(input[k]))
  set('socialInsuranceYen', input.socialInsuranceYen === null ? '' : String(input.socialInsuranceYen))
  set('spouse', input.spouse)
}

const yen = (v: number) => Math.round(v).toLocaleString('ja-JP') + '円'

function renderResult(input: SimulatorInput): void {
  const errors = validateInput(input)
  errorsEl.textContent = errors.join(' ')
  if (errors.length > 0) {
    summaryEl.classList.add('hidden')
    last = null
    return
  }
  const r = simulate(input)
  last = { input, result: r }
  $('limit').textContent = yen(r.limitRoundedYen)
  $('safe').textContent = `余裕を見た目安（上限の90%）: ${yen(r.safeLimitYen)}`
  $('remaining').textContent = `今年の残り枠: ${yen(r.remainingYen)}（寄附済み ${yen(input.donatedYen)}）`
  $('warning').textContent = r.overLimit
    ? `寄附済み額が上限の目安を超えています。超過分は自己負担になる可能性があります（自己負担の目安 ${yen(r.selfBurdenYen)}）。`
    : ''
  $('detail').textContent =
    `給与所得 ${yen(r.salaryIncomeYen)} / 社会保険料 ${yen(r.socialInsuranceYen)} / 所得税率 ${Math.round(r.incomeTaxRate * 100)}% / 住民税所得割額 ${yen(r.residentIncomeLevyYen)}`
  $('ref-body').innerHTML = referenceTable(input)
    .map((row) => `<tr><td>${yen(row.salaryYen)}</td><td>${yen(row.limitRoundedYen)}</td></tr>`)
    .join('')
  summaryEl.classList.remove('hidden')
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
  renderResult(readFormInput())
})

$('export-json').addEventListener('click', () => {
  download(inputToJsonBlob(readFormInput()), 'furusato-limit-settings.json')
})

$('import-json').addEventListener('click', () => importFile.click())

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

$('export-csv').addEventListener('click', () => {
  if (!last) {
    errorsEl.textContent = '先に「試算する」を押して結果を表示してください。'
    return
  }
  download(buildResultsCsvBlob(last.input, last.result), csvDownloadFileName())
})

const saved = loadInput() ?? DEFAULT_INPUT
fillForm(saved)
renderResult(saved)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
