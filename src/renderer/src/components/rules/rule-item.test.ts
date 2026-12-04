import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import enUS from '../../locales/en-US.json'
import zhCN from '../../locales/zh-CN.json'
import zhTW from '../../locales/zh-TW.json'
import ruRU from '../../locales/ru-RU.json'
import faIR from '../../locales/fa-IR.json'
import RuleItem from './rule-item'

let activeTranslations: Record<string, string> = zhCN as unknown as Record<string, string>

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (
      key: string,
      optionsOrDefault?: string | { defaultValue?: string; [k: string]: unknown }
    ) => {
      const template =
        activeTranslations[key] ??
        (typeof optionsOrDefault === 'string'
          ? optionsOrDefault
          : (optionsOrDefault?.defaultValue ?? key))
      if (!optionsOrDefault || typeof optionsOrDefault === 'string') return template
      return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) =>
        optionsOrDefault[name] !== undefined ? String(optionsOrDefault[name]) : ''
      )
    }
  })
}))

vi.mock('@renderer/lib/utils', () => ({
  cn: (...classes: Array<string | undefined | false | null>) => classes.filter(Boolean).join(' ')
}))

vi.mock('../ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children),
  DropdownMenuTrigger: ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  DropdownMenuContent: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children),
  DropdownMenuItem: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { role: 'menuitem' }, children),
  DropdownMenuSeparator: () => React.createElement('hr')
}))

vi.mock('@renderer/utils/ipc', () => ({
  mihomoRulesDisable: vi.fn()
}))

vi.mock('@renderer/review/version', () => ({
  isReviewCurrentVersion: () => false
}))

describe('RuleItem payload truncation and translations', () => {
  it('truncates long compound payload on a single line with title attribute', () => {
    activeTranslations = enUS as unknown as Record<string, string>
    const compoundPayload = '((NETWORK,UDP),(DST-PORT,3478-3479/5349-5350/19302-19309))'
    const html = renderToStaticMarkup(
      React.createElement(RuleItem, {
        index: 0,
        type: 'AND',
        payload: compoundPayload,
        proxy: 'REJECT',
        size: 1,
        extra: { disabled: false, hitCount: 3, hitAt: '', missCount: 0, missAt: '' }
      })
    )

    expect(html).toContain(compoundPayload)
    expect(html).toContain(`title="${compoundPayload}"`)
    expect(html).toContain('truncate')
    expect(html).toContain('3 hits')
    expect(html).not.toContain('break-words')
    expect(html).not.toContain('[overflow-wrap:anywhere]')
  })

  it('translates origin labels and hit counts using the active locale', () => {
    activeTranslations = zhCN as unknown as Record<string, string>
    const html = renderToStaticMarkup(
      React.createElement(RuleItem, {
        index: 0,
        type: 'GEOSITE',
        payload: 'category-ads-all',
        proxy: 'REJECT',
        size: 1,
        extra: { disabled: false, hitCount: 12, hitAt: '', missCount: 0, missAt: '' }
      })
    )

    expect(html).toContain('GeoSite 数据库')
    expect(html).toContain('命中 12 次')
    expect(html).not.toContain('GeoSite DB')
    expect(html).not.toContain('12 hits')
  })

  it('provides all rules.* translation keys across every supported locale', () => {
    const enRuleKeys = Object.keys(enUS).filter((k) => k.startsWith('rules.'))
    const locales = [
      ['zh-CN', zhCN],
      ['zh-TW', zhTW],
      ['ru-RU', ruRU],
      ['fa-IR', faIR]
    ] as const

    for (const [name, dict] of locales) {
      for (const key of enRuleKeys) {
        expect((dict as Record<string, unknown>)[key], `${name} missing ${key}`).toBeTypeOf(
          'string'
        )
      }
    }
  })

  it('renders three-dot actions menu with Enable/Disable and Edit and dims disabled rules with opacity', () => {
    activeTranslations = enUS as unknown as Record<string, string>
    const enabledHtml = renderToStaticMarkup(
      React.createElement(RuleItem, {
        index: 0,
        type: 'DOMAIN-SUFFIX',
        payload: 'example.com',
        proxy: 'DIRECT',
        size: 1,
        extra: { disabled: false, hitCount: 0, hitAt: '', missCount: 0, missAt: '' },
        onEdit: () => undefined
      })
    )
    expect(enabledHtml).toContain('Rule actions for example.com')
    expect(enabledHtml).toContain('Disable')
    expect(enabledHtml).toContain('Edit')
    expect(enabledHtml).not.toContain('opacity-50')

    const disabledHtml = renderToStaticMarkup(
      React.createElement(RuleItem, {
        index: 1,
        type: 'DOMAIN-SUFFIX',
        payload: 'disabled.example',
        proxy: 'DIRECT',
        size: 1,
        extra: { disabled: true, hitCount: 0, hitAt: '', missCount: 0, missAt: '' },
        onEdit: () => undefined
      })
    )
    expect(disabledHtml).toContain('Enable')
    expect(disabledHtml).toContain('Edit')
    expect(disabledHtml).toContain('opacity-50')
  })
})
