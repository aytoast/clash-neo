import { isMap, isScalar, isSeq, parseDocument, stringify } from 'yaml'
import { parseLocalRule } from '../../../../shared/local-rules'
import { geoRuleKey, type GeoRuleType } from './geo-rule-key'
import { isCustomRulesFile } from './rule-provenance'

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

function readCustomFile(item: IOverrideItem, raw: string, key: string) {
  const doc = parseDocument(raw)
  if (doc.errors.length || doc.warnings.length || !isMap(doc.contents)) {
    throw new Error('Check the YAML in ' + item.name + ' before editing routes.')
  }
  const rules = doc.get('+rules', true)
  if (rules !== undefined && !isSeq(rules))
    throw new Error('Expected a list in +rules of ' + item.name)
  const matches: { index: number; target: string; options: string[] }[] = []
  rules?.items.forEach((node, index) => {
    if (!isScalar(node) || typeof node.value !== 'string')
      throw new Error('Invalid rule in ' + item.name)
    const rule = parseLocalRule(node.value)
    if (geoRuleKey(rule.type, rule.payload, rule.options) === key) {
      matches.push({ index, target: rule.target, options: rule.options })
    }
  })
  return { item, raw, doc, matches }
}

type Edit = { id: string; before?: string; after: string }

function validNetwork(name: string, ipv6Only: boolean): boolean {
  const network = /^([a-f0-9:.]+)\/(0|[1-9]\d{0,2})$/i.exec(name)
  if (!network) return false
  const [, address, mask] = network
  if (address.includes(':')) {
    try {
      return Number(mask) <= 128 && Boolean(new URL('http://[' + address + ']').hostname)
    } catch {
      return false
    }
  }
  const parts = address.split('.')
  return (
    !ipv6Only &&
    Number(mask) <= 32 &&
    parts.length === 4 &&
    parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
  )
}

function validPayload(type: GeoRuleType, name: string): boolean {
  if (!name || name.trim() !== name || /[\r\n\0]/.test(name)) return false
  switch (type) {
    case 'GEOSITE':
    case 'GEOIP':
      return /^!?[A-Z0-9][A-Z0-9_.!-]*$/i.test(name)
    case 'IP-ASN':
      return /^[1-9]\d{0,9}$/.test(name) && Number(name) <= 4294967295
    case 'IP-CIDR':
    case 'IP-CIDR6':
      return validNetwork(name, type === 'IP-CIDR6')
    case 'DOMAIN-REGEX':
      // A comma inside a repeat count is data, not another rule field.
      return !name.replace(/\{\d+,\d*\}/g, '').includes(',')
    case 'DOMAIN':
    case 'DOMAIN-SUFFIX':
    case 'DOMAIN-KEYWORD':
      return !/[,\s()]/.test(name)
    default:
      return false
  }
}

const pendingWrites = new WeakSet<Storage>()

// Read directly through IPC. UI wrappers report write errors without rejecting their promises.
export async function saveGeoRule(
  storage: Storage,
  type: GeoRuleType,
  name: string,
  target: string | undefined,
  previous: string | undefined
): Promise<void> {
  if (
    !validPayload(type, name) ||
    (target !== undefined &&
      (!target.trim() || target !== target.trim() || /[,\r\n\0]/.test(target)))
  ) {
    throw new Error(
      type === 'GEOSITE' ? 'Invalid GeoSite category or route.' : 'Invalid rule or route.'
    )
  }
  if (pendingWrites.has(storage)) throw new Error('Another route is being saved. Try again.')
  pendingWrites.add(storage)
  try {
    await writeGeoRule(storage, type, name, target, previous)
  } finally {
    pendingWrites.delete(storage)
  }
}

export function saveGeoSiteRoute(
  storage: Storage,
  name: string,
  target: string | undefined,
  previous: string | undefined
): Promise<void> {
  return saveGeoRule(storage, 'GEOSITE', name, target, previous)
}

async function writeGeoRule(
  storage: Storage,
  type: GeoRuleType,
  name: string,
  target: string | undefined,
  previous: string | undefined
): Promise<void> {
  const key = geoRuleKey(type, name)
  const { items } = await storage.getOverrideConfig(true)
  const files = await Promise.all(
    items
      .filter((item) => item.global && isCustomRulesFile(item))
      .map(async (item) => readCustomFile(item, await storage.getOverride(item.id, 'yaml'), key))
  )
  const owner = files.find((file) => file.matches.length)
  if (owner?.matches[0].target !== previous)
    throw new Error('Route changed. Reopen it and try again.')
  const primary =
    owner ?? files.find(({ item }) => item.id === 'custom-rules' || item.name === 'Custom Rules')
  const payload = type === 'GEOSITE' ? name.toLowerCase() : name
  const options =
    owner?.matches[0].options ?? (type === 'IP-CIDR' || type === 'IP-CIDR6' ? ['no-resolve'] : [])
  const rule = target && [type, payload, target, ...options].join(',')
  const edits: Edit[] = []
  for (const file of files) {
    const { doc, raw, matches, item } = file
    // Rules with different DNS behavior can intentionally coexist.
    const matching = matches.filter((match) => match.options.join() === options.join())
    if (!matching.length && !(file === primary && rule)) continue
    for (const { index } of matching.reverse()) {
      if (file === primary && index === matches[0].index && rule) {
        doc.setIn(['+rules', index], rule)
      } else {
        doc.deleteIn(['+rules', index])
      }
    }
    if (!matches.length && rule) {
      if (!doc.has('+rules')) doc.set('+rules', doc.createNode([]))
      const list = doc.get('+rules', true)
      if (!isSeq(list)) throw new Error('Expected +rules to be a list.')
      list.items.unshift(doc.createNode(rule))
    }
    edits.push({ id: item.id, before: raw, after: doc.toString({ lineWidth: 0 }) })
  }
  if (!primary && rule) {
    edits.push({ id: crypto.randomUUID(), after: stringify({ '+rules': [rule] }) })
  }
  if (!edits.length) return

  const pending: Edit[] = []
  try {
    for (const edit of edits) {
      const { id, before, after } = edit
      if (before !== undefined && (await storage.getOverride(id, 'yaml')) !== before) {
        throw new Error('Custom Rules changed. Reopen this route.')
      }
      pending.push(edit)
      if (before === undefined) {
        await storage.addOverrideItem({
          id,
          name: 'Custom Rules',
          global: true,
          type: 'local',
          ext: 'yaml',
          file: after
        })
      } else {
        await storage.setOverride(id, 'yaml', after)
      }
      if ((await storage.getOverride(id, 'yaml')) !== after)
        throw new Error('Could not verify Custom Rules.')
    }
    await storage.mihomoHotReloadConfig()
    if (target) {
      const { rules } = await storage.mihomoRules()
      const first = rules.find(
        (r) => !r.extra?.disabled && geoRuleKey(r.type, r.payload ?? '') === key
      )
      if (first?.proxy !== target) throw new Error('The selected route was not loaded.')
    }
  } catch (error) {
    const restored = await Promise.allSettled(
      pending.map(async ({ id, before, after }) => {
        const value = await storage.getOverride(id, 'yaml')
        if (value === before) return
        if (value !== after) throw new Error('Custom Rules changed.')
        if (before === undefined) await storage.removeOverrideItem(id)
        else await storage.setOverride(id, 'yaml', before)
      })
    )
    if (restored.some((result) => result.status === 'rejected')) {
      throw new Error('Could not restore all changes. Check Custom Rules. ' + String(error))
    }
    if (pending.length) {
      try {
        await storage.mihomoHotReloadConfig()
      } catch {
        throw new Error('Files restored. Reload failed. ' + String(error))
      }
    }
    throw error
  }
}
