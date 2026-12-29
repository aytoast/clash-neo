import { isMap, isScalar, isSeq, parseDocument, stringify } from 'yaml'
import { normalizeRuleType, parseLocalRule } from '../../../../shared/local-rules'
import { normalizeGeoSiteHost } from '../../utils/geosite'
import { isCustomRulesFile } from '../rules/rule-provenance'

type Storage = Pick<
  typeof import('../../utils/ipc'),
  | 'getOverrideConfig'
  | 'getOverride'
  | 'setOverride'
  | 'addOverrideItem'
  | 'removeOverrideItem'
  | 'mihomoHotReloadConfig'
  | 'mihomoRules'
>

export interface ServiceRouteChange {
  hosts: string[]
  target: string
  undo: () => Promise<void>
}

type Edit = { id: string; before?: string; after?: string }
const pending = new WeakSet<Storage>()
const changed = 'Custom Rules changed. Reopen the service to review its routes.'

function normalizeHost(value: string): string {
  const host = normalizeGeoSiteHost(value)
  if (
    /[\r\n\0]/.test(value) ||
    !host.includes('.') ||
    !host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    /\.\d+$/.test(host)
  )
    throw new Error('Invalid service domain.')
  return host
}

async function plan(storage: Storage, hosts: Set<string>, target: string): Promise<Edit[]> {
  const { items } = await storage.getOverrideConfig(true)
  const files = items.filter((item) => item.global && isCustomRulesFile(item))
  const primary = files.find((item) => item.id === 'custom-rules' || item.name === 'Custom Rules')
  const additions = Array.from(hosts, (host) => ['DOMAIN', host, target].join(','))
  const edits: Edit[] = []
  for (const item of files) {
    const before = await storage.getOverride(item.id, 'yaml')
    const doc = parseDocument(before)
    if (doc.errors.length || doc.warnings.length || !isMap(doc.contents))
      throw new Error('Check the YAML in ' + item.name + ' before editing routes.')
    if (!doc.has('+rules')) {
      if (item !== primary) continue
      doc.set('+rules', doc.createNode([]))
    }
    const rules = doc.get('+rules', true)
    if (!isSeq(rules)) throw new Error('Expected a list in +rules of ' + item.name)
    const count = rules.items.length
    // Preserve order, options, comments and extra YAML keys on unrelated rules.
    rules.items = rules.items.filter((node) => {
      if (!isScalar(node) || typeof node.value !== 'string')
        throw new Error('Invalid rule in ' + item.name)
      const rule = parseLocalRule(node.value)
      return (
        normalizeRuleType(rule.type) !== 'DOMAIN' ||
        rule.options.includes('src') ||
        !hosts.has(normalizeGeoSiteHost(rule.payload))
      )
    })
    if (item === primary) rules.items.unshift(...additions.map((rule) => doc.createNode(rule)))
    else if (rules.items.length === count) continue
    const after = doc.toString({ lineWidth: 0 })
    if (before !== after) edits.push({ id: item.id, before, after })
  }
  if (!primary) edits.push({ id: crypto.randomUUID(), after: stringify({ '+rules': additions }) })
  return edits
}

async function read(storage: Storage, id: string): Promise<string | undefined> {
  const { items } = await storage.getOverrideConfig(true)
  const item = items.find((entry) => entry.id === id)
  if (!item) return undefined
  if (!item.global || !isCustomRulesFile(item)) throw new Error(changed)
  return storage.getOverride(id, 'yaml')
}

function reverse({ id, before, after }: Edit): Edit {
  return { id, before: after, after: before }
}

async function write(storage: Storage, { id, before, after }: Edit): Promise<void> {
  if (after === undefined) await storage.removeOverrideItem(id)
  else if (before === undefined) {
    await storage.addOverrideItem({
      id,
      name: 'Custom Rules',
      type: 'local',
      global: true,
      ext: 'yaml',
      file: after
    })
  } else await storage.setOverride(id, 'yaml', after)
  if ((await read(storage, id)) !== after) throw new Error('Could not verify Custom Rules.')
}

async function commit(storage: Storage, edits: Edit[], check?: () => Promise<void>): Promise<void> {
  const attempted: Edit[] = []
  try {
    for (const edit of edits) {
      if ((await read(storage, edit.id)) !== edit.before) throw new Error(changed)
      attempted.push(edit)
      await write(storage, edit)
    }
    if (attempted.length) await storage.mihomoHotReloadConfig()
    await check?.()
  } catch (error) {
    if (!attempted.length) throw error
    const restored = await Promise.allSettled(
      attempted.map(async (edit) => {
        const current = await read(storage, edit.id)
        if (current === edit.before) return
        if (current !== edit.after) throw new Error(changed)
        await write(storage, reverse(edit))
      })
    )
    if (restored.some((r) => r.status === 'rejected'))
      throw new Error('Could not restore every change. Check Custom Rules. ' + String(error))
    try {
      await storage.mihomoHotReloadConfig()
    } catch {
      throw new Error('Files restored. Reload failed. ' + String(error))
    }
    throw error
  }
}

async function exclusive<T>(storage: Storage, action: () => Promise<T>): Promise<T> {
  if (pending.has(storage)) throw new Error('Another route is being saved. Try again.')
  pending.add(storage)
  try {
    return await action()
  } finally {
    pending.delete(storage)
  }
}

// Only include observed hosts whose attribution explicitly allows routing. Never widen to a suffix.
export async function saveServiceRoute(
  storage: Storage,
  hosts: readonly string[],
  target: string
): Promise<ServiceRouteChange> {
  if (!hosts.length || !target || target.trim() !== target || /[,\r\n\0]/.test(target))
    throw new Error('Select at least one service domain and a valid route.')
  const unique = new Set(hosts.map(normalizeHost))
  return exclusive(storage, async () => {
    const edits = await plan(storage, unique, target)
    await commit(storage, edits, async () => {
      // The first active rules must be the whole batch. An earlier catch-all could shadow it.
      const { rules } = await storage.mihomoRules()
      const remaining = new Set(unique)
      for (const rule of rules) {
        if (rule.extra?.disabled) continue
        if (
          normalizeRuleType(rule.type) !== 'DOMAIN' ||
          rule.proxy !== target ||
          !remaining.delete(normalizeGeoSiteHost(rule.payload ?? ''))
        )
          break
        if (!remaining.size) return
      }
      throw new Error('The service routes could not take priority. Check Custom Rules.')
    })
    return {
      hosts: [...unique],
      target,
      undo: () => exclusive(storage, () => commit(storage, edits.map(reverse)))
    }
  })
}
