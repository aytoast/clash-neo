import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInstance } from 'i18next'
import type { Config } from 'driver.js'
import enUS from '../../../shared/locales/en-US.json'
import zhCN from '../../../shared/locales/zh-CN.json'

const mocks = vi.hoisted(() => ({
  driver: vi.fn(),
  setConfig: vi.fn(),
  isActive: vi.fn(),
  getActiveIndex: vi.fn(),
  drive: vi.fn()
}))

vi.mock('driver.js', () => ({ driver: mocks.driver }))

describe('tour language synchronization', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.resetAllMocks()
    mocks.driver.mockReturnValue({
      setConfig: mocks.setConfig,
      isActive: mocks.isActive,
      getActiveIndex: mocks.getActiveIndex,
      drive: mocks.drive
    })
  })

  it.each([true, false])('targets the visible navigation when compact is %s', async (compact) => {
    const { createTourDriver } = await import('./tour')
    const i18n = createInstance()
    await i18n.init({ lng: 'en-US', resources: { 'en-US': { translation: enUS } } })
    createTourDriver(i18n.t, compact)
    const config = mocks.driver.mock.calls[0][0] as Config
    const tabs = config.steps?.slice(1) ?? []
    const container = compact ? 'nav' : 'aside'
    expect(tabs.map((step) => step.element)).toEqual(
      ['/dashboard', '/proxies', '/routing', '/connections', '/settings'].map(
        (route) => `${container} [data-tour-route="${route}"]`
      )
    )
    for (const step of tabs) {
      expect(step.popover?.side).toBe(compact ? 'top' : 'right')
      expect(step.popover?.onNextClick).toBeUndefined()
      expect(step.popover?.description).not.toContain('guide.tabs.')
    }
  })

  it.each([false, true])('updates translated text with an active tour: %s', async (active) => {
    const { createTourDriver, getDriver } = await import('./tour')
    const i18n = createInstance()
    await i18n.init({
      lng: 'en-US',
      resources: {
        'en-US': { translation: enUS },
        'zh-CN': { translation: zhCN }
      }
    })
    createTourDriver(i18n.t, false)
    const initialDriver = getDriver()
    const initialConfig = mocks.driver.mock.calls[0][0] as Config
    expect(initialConfig.steps?.[0].popover?.title).toBe(enUS['guide.welcome.title'])

    mocks.isActive.mockReturnValue(active)
    mocks.getActiveIndex.mockReturnValue(3)
    await i18n.changeLanguage('zh-CN')
    createTourDriver(i18n.t, false)

    expect(mocks.driver).toHaveBeenCalledOnce()
    expect(getDriver()).toBe(initialDriver)
    const updatedConfig = mocks.setConfig.mock.calls[0][0] as Config
    expect(updatedConfig.steps?.[0].popover?.title).toBe(zhCN['guide.welcome.title'])
    expect(updatedConfig.steps?.[0].popover?.description).toBe(zhCN['guide.welcome.description'])
    expect(updatedConfig.nextBtnText).toBe(zhCN['common.next'])
    expect(updatedConfig.prevBtnText).toBe(zhCN['common.prev'])
    expect(updatedConfig.doneBtnText).toBe(zhCN['common.done'])
    if (active) expect(mocks.drive).toHaveBeenCalledWith(3)
    else expect(mocks.drive).not.toHaveBeenCalled()
  })
})
