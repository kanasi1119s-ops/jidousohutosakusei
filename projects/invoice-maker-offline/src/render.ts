import { computeDocument, formatQty, formatYen } from './calc'
import { DOC_TYPE_LABEL } from './csv'
import { h } from './dom'
import { isValidRegistrationNumber, normalizeRegistrationNumber } from './normalize'
import type { DocState, Issuer } from './types'

function dateJa(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : ''
}

function multiline(text: string): Array<Node | string> {
  const out: Array<Node | string> = []
  text.split(/\r?\n/).forEach((line, i) => {
    if (i > 0) out.push(document.createElement('br'))
    out.push(line)
  })
  return out
}

/** 書類の警告（法令要件の不足など）を返す。作成は妨げない */
export function documentWarnings(doc: DocState, issuer: Issuer): string[] {
  const w: string[] = []
  if (doc.docType === 'invoice') {
    const reg = normalizeRegistrationNumber(issuer.registrationNumber)
    if (!reg) {
      w.push('登録番号が未入力です。適格請求書（インボイス）として発行する場合は、T＋13桁の登録番号が必要です。免税事業者などで登録がない場合は、そのまま請求書として利用できます。')
    } else if (!isValidRegistrationNumber(reg)) {
      w.push('登録番号の形式が正しくありません（「T」＋数字13桁）。')
    }
    if (!doc.clientName.trim()) w.push('宛名が未入力です（適格請求書には書類の交付を受ける事業者の氏名または名称の記載が必要です）。')
    if (!issuer.name.trim()) w.push('発行者名が未入力です。')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(doc.issueDate)) w.push('発行日（取引年月日の目安）が未入力です。')
  }
  return w
}

export function renderPreview(target: HTMLElement, doc: DocState, issuer: Issuer): void {
  const c = computeDocument(doc)
  const title = DOC_TYPE_LABEL[doc.docType]
  const reg = normalizeRegistrationNumber(issuer.registrationNumber)
  const hasReduced = c.lines.some((l) => l.taxRate === 8)
  const priceLabel = doc.priceMode === 'exclusive' ? '金額(税抜)' : '金額(税込)'

  const head = h(
    'div',
    { class: 'pv-head' },
    h('h2', { class: 'pv-title' }, title),
    h(
      'dl',
      { class: 'pv-meta' },
      h('dt', {}, `${title}番号`),
      h('dd', {}, doc.number),
      h('dt', {}, '発行日'),
      h('dd', {}, dateJa(doc.issueDate)),
    ),
  )

  const clientLine = [doc.clientName, doc.clientName ? doc.honorific : ''].join(' ').trim()
  const party = h(
    'div',
    { class: 'pv-parties' },
    h(
      'div',
      { class: 'pv-client' },
      h('p', { class: 'pv-client-name' }, clientLine),
      doc.subject ? h('p', {}, `件名: ${doc.subject}`) : null,
      doc.docType === 'invoice' && doc.dueDate ? h('p', {}, `お支払期限: ${dateJa(doc.dueDate)}`) : null,
    ),
    h(
      'div',
      { class: 'pv-issuer' },
      h('p', { class: 'pv-issuer-name' }, issuer.name),
      issuer.postal ? h('p', {}, `〒${issuer.postal}`) : null,
      issuer.address ? h('p', {}, ...multiline(issuer.address)) : null,
      issuer.tel ? h('p', {}, `TEL: ${issuer.tel}`) : null,
      issuer.email ? h('p', {}, issuer.email) : null,
      reg && doc.docType === 'invoice' ? h('p', { class: 'pv-reg' }, `登録番号: ${reg}`) : null,
    ),
  )

  const totalLabel = doc.docType === 'invoice' ? 'ご請求金額' : doc.docType === 'quote' ? 'お見積金額' : '納品金額'
  const headlineAmount = doc.docType === 'invoice' ? c.payable : c.grossTotal
  const total = h(
    'div',
    { class: 'pv-total' },
    h('span', {}, doc.withholding && doc.docType === 'invoice' ? `${totalLabel}（税込・源泉徴収後）` : `${totalLabel}（税込）`),
    h('strong', { id: 'pv-total-amount' }, formatYen(headlineAmount)),
  )

  const tbody = h('tbody')
  for (const l of c.lines) {
    tbody.append(
      h(
        'tr',
        {},
        h('td', { class: 'pv-name' }, l.name + (l.taxRate === 8 ? ' ※' : '')),
        h('td', { class: 'num' }, formatQty(l.qtyCenti)),
        h('td', { class: 'num' }, formatYen(l.unitPrice)),
        h('td', { class: 'num' }, l.taxRate === 0 ? '対象外' : `${l.taxRate}%`),
        h('td', { class: 'num' }, formatYen(l.amount)),
      ),
    )
  }
  const items = h(
    'table',
    { class: 'pv-items' },
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('th', {}, '品名'),
        h('th', { class: 'num' }, '数量'),
        h('th', { class: 'num' }, '単価'),
        h('th', { class: 'num' }, '税率'),
        h('th', { class: 'num' }, priceLabel),
      ),
    ),
    tbody,
  )

  const sumBody = h('tbody')
  for (const r of c.rates) {
    sumBody.append(
      h(
        'tr',
        {},
        h('td', {}, r.rate === 0 ? '非課税・不課税' : `${r.rate}%対象${r.rate === 8 ? '（軽減税率）' : ''}`),
        h('td', { class: 'num' }, formatYen(r.net)),
        h('td', { class: 'num' }, r.rate === 0 ? '-' : formatYen(r.tax)),
        h('td', { class: 'num' }, formatYen(r.gross)),
      ),
    )
  }
  const summary = h(
    'table',
    { class: 'pv-summary' },
    h(
      'thead',
      {},
      h('tr', {}, h('th', {}, '税率区分'), h('th', { class: 'num' }, '税抜金額'), h('th', { class: 'num' }, '消費税額'), h('th', { class: 'num' }, '税込金額')),
    ),
    sumBody,
    h(
      'tfoot',
      {},
      h('tr', {}, h('th', {}, '合計'), h('td', { class: 'num' }, formatYen(c.netTotal)), h('td', { class: 'num' }, formatYen(c.taxTotal)), h('td', { class: 'num' }, formatYen(c.grossTotal))),
      doc.withholding && doc.docType === 'invoice'
        ? h('tr', {}, h('th', { colspan: '3' }, '源泉徴収税額（復興特別所得税を含む）'), h('td', { class: 'num', id: 'pv-withholding' }, `-${formatYen(c.withholding)}`))
        : null,
    ),
  )

  const bank = doc.docType === 'invoice' && issuer.bankInfo ? h('div', { class: 'pv-box' }, h('h3', {}, 'お振込先'), h('p', {}, ...multiline(issuer.bankInfo))) : null
  const notes = doc.notes ? h('div', { class: 'pv-box' }, h('h3', {}, '備考'), h('p', {}, ...multiline(doc.notes))) : null
  const foot = hasReduced ? h('p', { class: 'pv-foot' }, '※ は軽減税率（8%）対象です。') : null

  target.replaceChildren(...[head, party, total, items, summary, foot, bank, notes].filter((n): n is HTMLElement => n !== null))
}
