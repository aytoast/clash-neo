import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { defaultLocalDraft } from '../../shared/local-config'
import { parse, stringify } from '../utils/yaml'
import {
  clearAppliedProfile,
  confirmAppliedProfile,
  getAppliedProfile
} from '../core/applied-profile'
import { compileLocalConfig } from './compiler'
import { mergeAdditionalProxySources } from './runtime-source-merge'

const executable = process.env.MIHOMO_EXECUTABLE
const suite = executable ? describe : describe.skip
suite('source merge with an isolated Mihomo core', () => {
  it('reuses a matching node from an inline provider without changing the selection', async () => {
    if (!executable) throw new Error('Mihomo executable is missing')
    const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-inline-merge-engine-'))
    const socket = createServer()
    await new Promise<void>((resolve) => socket.listen(0, '127.0.0.1', resolve))
    const port = (socket.address() as AddressInfo).port
    await new Promise<void>((resolve) => socket.close(() => resolve()))
    const secret = randomBytes(24).toString('hex')
    const file = path.join(dir, 'config.yaml')
    const base = {
      'mixed-port': 0,
      dns: { enable: false },
      'external-controller': `127.0.0.1:${port}`,
      secret,
      profile: { 'store-selected': true },
      proxies: [],
      'proxy-providers': {
        Cloud: {
          type: 'inline',
          'exclude-type': 'SS',
          payload: [
            { name: 'existing', type: 'http', server: 'same.invalid', port: 8080 },
            { name: 'existing', type: 'http', server: 'different.invalid', port: 8080 },
            {
              name: 'excluded',
              type: 'ss',
              server: 'ss.invalid',
              port: 443,
              cipher: 'aes-128-gcm',
              password: 'example'
            }
          ]
        }
      },
      'proxy-groups': [
        { name: 'PICK', type: 'select', proxies: ['DIRECT'], use: ['Cloud'] },
        { name: 'OTHER', type: 'select', proxies: ['DIRECT'] }
      ],
      rules: ['MATCH,PICK']
    }
    await writeFile(file, stringify(base))
    const child = spawn(executable, ['-d', dir, '-f', file], { windowsHide: true, stdio: 'ignore' })
    const request = (url: string, init: RequestInit = {}) =>
      fetch(`http://127.0.0.1:${port}${url}`, {
        ...init,
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(2000)
      })
    try {
      await vi.waitFor(async () => expect((await request('/proxies/PICK')).ok).toBe(true), {
        timeout: 10000
      })
      const provider = (await (await request('/providers/proxies/Cloud')).json()) as {
        proxies: Array<{ name: string }>
      }
      expect(provider.proxies.map((node) => node.name)).toEqual(['existing'])
      expect(
        (
          await request('/proxies/PICK', {
            method: 'PUT',
            body: JSON.stringify({ name: 'existing' })
          })
        ).ok
      ).toBe(true)
      const merged = mergeAdditionalProxySources(base, [
        {
          id: 'duplicate',
          name: 'duplicate',
          definition: { name: 'duplicate', type: 'http', server: 'same.invalid', port: 8080 }
        },
        {
          id: 'new',
          name: 'new',
          definition: { name: 'new', type: 'http', server: 'new.invalid', port: 8081 }
        }
      ])
      expect(merged.proxies).toEqual([expect.objectContaining({ name: 'new' })])
      await writeFile(file, stringify(merged))
      const reload = await request('/configs?force=true', {
        method: 'PUT',
        body: JSON.stringify({ path: file })
      })
      expect(reload.ok).toBe(true)
      const group = (await (await request('/proxies/PICK')).json()) as {
        now: string
        all: string[]
      }
      expect(group.now).toBe('existing')
      expect(group.all).toContain('new')
      expect(group.all.filter((name) => name === 'existing')).toHaveLength(1)
      const other = (await (await request('/proxies/OTHER')).json()) as {
        now: string
        all: string[]
      }
      expect(other.now).toBe('DIRECT')
      expect(other.all).toContain('existing')
      expect(other.all).toContain('new')
      const hop = { name: 'source-hop', type: 'http', server: 'same.invalid', port: 8080 }
      const chain = mergeAdditionalProxySources(base, [
        { id: 'hop', name: 'source-hop', definition: hop },
        {
          id: 'exit',
          name: 'exit',
          definition: {
            name: 'exit',
            type: 'http',
            server: 'exit.invalid',
            port: 8081,
            'dialer-proxy': 'source-hop'
          },
          dialerId: 'hop',
          dependencies: [hop]
        }
      ])
      await writeFile(file, stringify(chain))
      const chainedReload = await request('/configs?force=true', {
        method: 'PUT',
        body: JSON.stringify({ path: file })
      })
      expect(chainedReload.ok, await chainedReload.text()).toBe(true)
      expect(((await (await request('/proxies/PICK')).json()) as { now: string }).now).toBe(
        'existing'
      )
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill()
        await new Promise<void>((resolve) => child.once('close', () => resolve()))
      }
      await rm(dir, { recursive: true, force: true })
    }
  }, 20000)
  it('preserves selection when a shared local node remains after one source is removed', async () => {
    if (!executable) throw new Error('Mihomo executable is missing')
    const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-local-merge-engine-'))
    const socket = createServer()
    await new Promise<void>((resolve) => socket.listen(0, '127.0.0.1', resolve))
    const port = (socket.address() as AddressInfo).port
    await new Promise<void>((resolve) => socket.close(() => resolve()))
    const secret = randomBytes(24).toString('hex')
    const file = path.join(dir, 'config.yaml')
    const draft = defaultLocalDraft()
    draft.modules.general = stringify({ 'mixed-port': 0, mode: 'rule', 'allow-lan': false })
    draft.modules.dns = stringify({ enable: false })
    draft.modules['proxy-groups'] = stringify([
      { name: 'PICK', type: 'select', proxies: ['DIRECT', 'same'] }
    ])
    draft.modules.rules = stringify(['MATCH,PICK'])
    const shared = { name: 'same', type: 'http', server: 'same.invalid', port: 80 }
    draft.sources = ['one', 'two'].map((id) => ({
      id,
      name: id,
      mode: 'extract',
      prefix: '',
      interval: 0,
      proxies: [shared]
    }))
    const build = () => {
      const result = compileLocalConfig(draft)
      expect(result.errors).toEqual([])
      return {
        ...(parse(result.yaml) as object),
        'external-controller': `127.0.0.1:${port}`,
        secret,
        profile: { 'store-selected': true }
      }
    }
    const initial = build()
    await writeFile(file, stringify(initial))
    const child = spawn(executable, ['-d', dir, '-f', file], { windowsHide: true, stdio: 'ignore' })
    const request = (url: string, init: RequestInit = {}) =>
      fetch(`http://127.0.0.1:${port}${url}`, {
        ...init,
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(2000)
      })
    try {
      let ready = false
      for (let attempts = 0; attempts < 100 && child.exitCode === null; attempts++) {
        try {
          if ((await request('/proxies/PICK')).ok) {
            ready = true
            break
          }
        } catch {
          /* Wait for the isolated core. */
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      expect(ready).toBe(true)
      await confirmAppliedProfile(initial, async () => {})
      await expect(
        confirmAppliedProfile({ proxies: [] }, async () => {
          const response = await request('/configs?force=true', {
            method: 'PUT',
            body: JSON.stringify({ path: path.join(dir, 'missing.yaml') })
          })
          if (!response.ok) throw new Error('reload rejected')
        })
      ).rejects.toThrow('reload rejected')
      expect(getAppliedProfile()).toEqual(initial)
      expect(
        (await request('/proxies/PICK', { method: 'PUT', body: JSON.stringify({ name: 'same' }) }))
          .ok
      ).toBe(true)
      draft.sources.shift()
      const merged = build()
      await writeFile(file, stringify(merged))
      await confirmAppliedProfile(merged, async () => {
        const response = await request('/configs?force=true', {
          method: 'PUT',
          body: JSON.stringify({ path: file })
        })
        if (!response.ok) throw new Error('reload rejected')
      })
      expect(getAppliedProfile()).toEqual(merged)
      const group = (await (await request('/proxies/PICK')).json()) as {
        now: string
        all: string[]
      }
      expect(group.now).toBe('same')
      expect(group.all.filter((name) => name === 'same')).toHaveLength(1)
    } finally {
      clearAppliedProfile()
      if (child.exitCode === null && child.signalCode === null) {
        child.kill()
        await new Promise<void>((resolve) => child.once('close', () => resolve()))
      }
      await rm(dir, { recursive: true, force: true })
    }
  }, 20000)
  it('preserves the selected node when a source is added and the configuration reloads', async () => {
    if (!executable) throw new Error('Mihomo executable is missing')
    const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-merge-engine-'))
    const socket = createServer()
    await new Promise<void>((resolve) => socket.listen(0, '127.0.0.1', resolve))
    const port = (socket.address() as AddressInfo).port
    await new Promise<void>((resolve) => socket.close(() => resolve()))
    const secret = randomBytes(24).toString('hex')
    const file = path.join(dir, 'config.yaml')
    const initial = {
      'external-controller': `127.0.0.1:${port}`,
      secret,
      'log-level': 'warning',
      profile: { 'store-selected': true },
      proxies: [
        { name: 'Old A', type: 'http', server: 'a.invalid', port: 80 },
        { name: 'Old B', type: 'http', server: 'b.invalid', port: 80 }
      ],
      'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['Old A', 'Old B'] }],
      rules: ['MATCH,PICK']
    }
    await writeFile(file, stringify(initial))
    const child = spawn(executable, ['-d', dir, '-f', file], {
      windowsHide: true,
      stdio: 'ignore'
    })
    const request = (url: string, init: RequestInit = {}) =>
      fetch(`http://127.0.0.1:${port}${url}`, {
        ...init,
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(2000)
      })
    try {
      let ready = false
      for (let attempts = 0; attempts < 100 && child.exitCode === null; attempts++) {
        try {
          if ((await request('/proxies/PICK')).ok) {
            ready = true
            break
          }
        } catch {
          /* Wait for the isolated core. */
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      expect(ready).toBe(true)
      expect(
        (await request('/proxies/PICK', { method: 'PUT', body: JSON.stringify({ name: 'Old B' }) }))
          .ok
      ).toBe(true)
      const merged = mergeAdditionalProxySources(initial, [
        {
          id: 'new',
          name: 'New',
          definition: { name: 'New', type: 'http', server: 'new.invalid', port: 80 }
        },
        {
          id: 'hop-a',
          name: 'Hop A',
          definition: { name: 'hop', type: 'http', server: 'hop-a.invalid', port: 80 }
        },
        {
          id: 'exit-a',
          name: 'Exit A',
          definition: {
            name: 'exit',
            type: 'http',
            server: 'exit-a.invalid',
            port: 80,
            'dialer-proxy': 'hop'
          },
          dialerId: 'hop-a'
        },
        {
          id: 'hop-b',
          name: 'Hop B',
          definition: { name: 'hop', type: 'http', server: 'hop-b.invalid', port: 80 }
        },
        {
          id: 'exit-b',
          name: 'Exit B',
          definition: {
            name: 'exit',
            type: 'http',
            server: 'exit-b.invalid',
            port: 80,
            'dialer-proxy': 'hop'
          },
          dialerId: 'hop-b'
        }
      ])
      await writeFile(file, stringify(merged))
      expect(
        (
          await request('/configs?force=true', {
            method: 'PUT',
            body: JSON.stringify({ path: file })
          })
        ).ok
      ).toBe(true)
      const group = (await (await request('/proxies/PICK')).json()) as {
        now: string
        all: string[]
      }
      expect(group.now).toBe('Old B')
      expect(group.all).toContain('New')
      expect(group.all).toContain('Exit A')
      expect(group.all).toContain('Exit B')
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill()
        await new Promise<void>((resolve) => child.once('close', () => resolve()))
      }
      await rm(dir, { recursive: true, force: true })
    }
  }, 20000)
})
