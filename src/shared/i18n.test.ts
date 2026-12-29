import { expect, it } from 'vitest'
import { initI18n } from './i18n'

it('loads additional dictionaries on selection and retains the English fallback', async () => {
  const i18n = await initI18n({ lng: 'en-US' })
  expect(i18n.hasResourceBundle('ru-RU', 'translation')).toBe(false)
  expect(i18n.t('common.next')).toBe('Next')
  for (const [language, label] of [
    ['ru-RU', 'Далее'],
    ['fa-IR', 'بعدی'],
    ['zh-TW', '下一步'],
    ['zh-CN', '下一步'],
    ['unknown', 'Next']
  ]) {
    await i18n.changeLanguage(language)
    expect(i18n.t('common.next')).toBe(label)
  }
})
