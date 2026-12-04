export type ProxyOptionKind = 'group' | 'node' | 'builtin'

export function proxyOptionKind(option: { type: string; all?: unknown }): ProxyOptionKind {
  if (Array.isArray(option.all)) return 'group'
  if (
    ['DIRECT', 'REJECT', 'REJECTDROP', 'COMPATIBLE', 'PASS'].includes(
      option.type.replace(/[-_]/g, '').toUpperCase()
    )
  )
    return 'builtin'
  return 'node'
}
