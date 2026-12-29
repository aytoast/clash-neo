import i18next, { type BackendModule } from 'i18next'
import enUS from './locales/en-US.json'
import zhCN from './locales/zh-CN.json'

// Startup error dialogs use these dictionaries before i18next is initialized.
export const resources = {
  'en-US': { translation: enUS },
  'zh-CN': { translation: zhCN }
}

const localeLoaders = {
  'zh-TW': () => import('./locales/zh-TW.json'),
  'ru-RU': () => import('./locales/ru-RU.json'),
  'fa-IR': () => import('./locales/fa-IR.json')
}

const localBackend: BackendModule = {
  type: 'backend',
  init() {
    // The backend reads bundled modules and needs no runtime configuration.
  },
  read(language, _namespace, callback) {
    if (!Object.hasOwn(localeLoaders, language)) return callback(null, {})
    const load = localeLoaders[language as keyof typeof localeLoaders]
    void load().then(
      (data) => callback(null, data.default),
      (error) => callback(error, false)
    )
  }
}

export const defaultConfig = {
  resources,
  partialBundledLanguages: true,
  lng: 'zh-CN',
  fallbackLng: 'en-US',
  interpolation: {
    escapeValue: false
  }
}

export const initI18n = async (options = {}): Promise<typeof i18next> => {
  await i18next.use(localBackend).init({
    ...defaultConfig,
    ...options
  })
  return i18next
}

export default i18next
