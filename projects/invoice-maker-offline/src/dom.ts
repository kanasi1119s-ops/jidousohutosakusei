/** ユーザー入力を innerHTML に入れないための小さなDOMビルダー（常に textContent で挿入する） */
export function h(
  tag: string,
  attrs: Record<string, string> = {},
  ...children: Array<Node | string | null | undefined>
): HTMLElement {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  for (const c of children) {
    if (c === null || c === undefined) continue
    el.append(typeof c === 'string' ? document.createTextNode(c) : c)
  }
  return el
}
