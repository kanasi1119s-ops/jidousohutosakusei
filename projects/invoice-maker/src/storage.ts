import { emptyIssuer, parseWorkspaceJson, workspaceToJson, type Workspace } from './model'

const KEY = 'invoice-maker:workspace:v1'

export function loadWorkspace(): Workspace {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return parseWorkspaceJson(raw)
  } catch {
    // 破損・利用不可でも空の状態で起動する
  }
  return { issuer: emptyIssuer(), invoices: [] }
}

export function saveWorkspace(ws: Workspace): boolean {
  try {
    localStorage.setItem(KEY, workspaceToJson(ws))
    return true
  } catch {
    return false
  }
}

export function workspaceBlob(ws: Workspace): Blob {
  return new Blob([workspaceToJson(ws)], { type: 'application/json;charset=utf-8' })
}
