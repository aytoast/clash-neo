import { describe, expect, it } from 'vitest'
import { ServiceAssociations } from './service-associations'

const process = 'OtherBrowser.exe'
const service = {
  id: 'test-product',
  name: 'Test Product',
  evidence: 'Domain · product.test',
  routable: true
}
const anchor = { host: 'product.test', process, service }
const other = { host: 'store.test', process, service: { ...service, id: 'store', name: 'Store' } }
const candidate = { host: 'images.unknown.test', process }
const background = { host: 'unrelated.test', process }
const gap = 180_000
const end = 12 * gap

// Four independent visits plus eight background windows in the same process.
function learn(model: ServiceAssociations, candidateApp = process) {
  for (let i = 0; i < 12; i++) {
    const time = i * gap
    model.observe(time, [i % 3 ? background : anchor])
    if (!(i % 3)) model.observe(time + 3000, [{ ...candidate, process: candidateApp }])
  }
  model.observe(end, [])
}

describe('on-device service associations', () => {
  it('learns an exact host in one app across bursts and only for display', () => {
    const model = new ServiceAssociations()
    learn(model)
    expect(model.match('IMAGES.UNKNOWN.TEST.', 'C:\\Apps\\otherbrowser')).toEqual({
      id: service.id,
      name: service.name,
      evidence: 'Observed together in 4 sessions',
      routable: false
    })
    expect(model.match(candidate.host, 'different')).toBeUndefined()
    expect(model.match('other.unknown.test', process)).toBeUndefined()
    expect(model.match(candidate.host)).toBeUndefined()
    expect(model.match(anchor.host, process)).toBeUndefined()
    expect(model.match(background.host, process)).toBeUndefined()
  })

  it('rejects repeated connections in one session, weak hints and simultaneous competing services', () => {
    for (const anchors of [
      [anchor],
      [{ ...anchor, service: { ...service, routable: false } }],
      [anchor, other]
    ]) {
      const model = new ServiceAssociations()
      const interval = anchors[0].service.routable && anchors.length === 1 ? 15_000 : gap
      for (let i = 0; i < 12; i++) {
        model.observe(
          i * interval,
          i < 4 ? [...anchors, candidate, candidate, candidate] : [background]
        )
      }
      model.observe(end, [])
      expect(model.match(candidate.host, process)).toBeUndefined()
    }
  })

  it('requires lift against same-app background traffic, never the app alone', () => {
    const model = new ServiceAssociations()
    for (let i = 0; i < 16; i++) model.observe(i * gap, i % 3 ? [anchor] : [anchor, candidate])
    model.observe(16 * gap, [])
    expect(model.match(candidate.host, process)).toBeUndefined()
    const independent = new ServiceAssociations()
    learn(independent, 'different')
    expect(independent.match(candidate.host, 'different')).toBeUndefined()
  })

  it('treats repeated activity within a continuous visit as one session', () => {
    const model = new ServiceAssociations()
    for (let i = 0; i < 90; i++)
      model.observe(i * 15_000, i < 30 ? [anchor, candidate] : [background])
    model.observe(end, [])
    expect(model.match(candidate.host, process)).toBeUndefined()
  })

  it('suppresses a conflicting association even before the new window finishes', () => {
    const model = new ServiceAssociations()
    learn(model)
    model.observe(end, [other, candidate])
    expect(model.match(candidate.host, process)).toBeUndefined()
  })

  it('withdraws an association when a different service or negative evidence appears', () => {
    for (const negative of [[other, candidate], [candidate]]) {
      const model = new ServiceAssociations()
      learn(model)
      expect(model.match(candidate.host, process)).toBeDefined()
      model.observe(end, negative)
      model.observe(end + gap, [])
      expect(model.match(candidate.host, process)).toBeUndefined()
    }
  })

  it('drops inferred labels immediately when the domain has a direct match', () => {
    const model = new ServiceAssociations()
    learn(model)
    model.observe(end, [{ ...candidate, service: other.service }])
    expect(model.match(candidate.host, process)).toBeUndefined()
  })

  it('restores only aggregate counters and requires a fresh trusted anchor after a restart', () => {
    const model = new ServiceAssociations()
    learn(model)
    const frozen = model.serialize()
    for (const value of [
      candidate.host,
      anchor.host,
      process.toLowerCase(),
      service.name,
      service.id
    ]) {
      expect(frozen).not.toContain(value)
    }
    const restored = new ServiceAssociations(frozen, end)
    expect(restored.match(candidate.host, process)).toBeUndefined()
    restored.observe(end, [anchor])
    expect(restored.match(candidate.host, process)?.id).toBe(service.id)
    const later = 15 * 86_400_000
    restored.observe(later, [])
    expect(restored.serialize()).toBe('')
    expect(new ServiceAssociations(frozen, later).serialize()).toBe('')
    expect(new ServiceAssociations('{malformed', end).serialize()).toBe('')
  })
})
