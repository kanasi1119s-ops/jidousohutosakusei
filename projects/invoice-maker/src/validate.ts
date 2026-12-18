import { normalizeRegistrationNumber } from './format'
import type { Invoice, Issuer } from './storage'

/** 適格請求書として発行する前に確認したい点を日本語で返す（エラーではなく警告） */
export function validateInvoice(inv: Invoice, issuer: Issuer): string[] {
  const w: string[] = []
  if (!issuer.name.trim()) w.push('発行者の氏名または名称が未入力です。')
  if (!issuer.registrationNumber.trim()) {
    w.push('登録番号（T＋13桁）が未入力です。適格請求書として発行する場合は必要です。')
  } else if (!normalizeRegistrationNumber(issuer.registrationNumber)) {
    w.push('登録番号は「T」＋数字13桁の形式で入力してください（例: T1234567890123）。')
  }
  if (!inv.clientName.trim()) w.push('請求先（取引先名）が未入力です。')
  if (!inv.issueDate) w.push('発行日（取引年月日の目安）が未入力です。')
  if (!inv.number.trim()) w.push('請求書番号が未入力です。')
  if (inv.items.length === 0) w.push('明細が1行もありません。')
  inv.items.forEach((it, idx) => {
    const n = idx + 1
    if (!it.name.trim()) w.push(`明細${n}行目: 品名が未入力です。`)
    if (!(it.quantity > 0)) w.push(`明細${n}行目: 数量が0以下または未入力です。`)
  })
  return w
}
