import React, { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import BasePage from '@renderer/components/base/base-page'
import { InlineSearchButton } from '@renderer/components/base/inline-search-button'
import SettingsHubV2 from '@renderer/components/settings-v2/settings-hub-v2'
import Actions from '@renderer/components/settings/actions'
import GeneralConfig from '@renderer/components/settings/general-config'
import LocalBackupConfig from '@renderer/components/settings/local-backup-config'
import MihomoConfig from '@renderer/components/settings/mihomo-config'
import ShortcutConfig from '@renderer/components/settings/shortcut-config'
import WebdavConfig from '@renderer/components/settings/webdav-config'
import SettingCard from '@renderer/components/base/base-setting-card'
import SettingItem from '@renderer/components/base/base-setting-item'
import { version } from '@renderer/utils/init'
import { getReviewVersion } from '@renderer/review/version'
import { CgWebsite } from 'react-icons/cg'
import { FaTelegramPlane } from 'react-icons/fa'
import { IoLogoGithub } from 'react-icons/io5'
import {
  LuChevronRight,
  LuCompass,
  LuFileCode,
  LuGlobe,
  LuLayers,
  LuTerminal
} from 'react-icons/lu'
import DnsPage from './dns'
import MihomoPage from './mihomo'
import SnifferPage from './sniffer'
import TunPage from './tun'

type SettingsCategory = 'traffic' | 'core' | 'general' | 'data' | 'shortcuts' | 'about'

const LEGACY_TAB_MAP: Record<string, { category: SettingsCategory; section?: string }> = {
  app: { category: 'general' },
  general: { category: 'general' },
  traffic: { category: 'traffic' },
  tun: { category: 'traffic', section: 'tun' },
  core: { category: 'core' },
  kernel: { category: 'core', section: 'kernel' },
  dns: { category: 'core', section: 'dns' },
  sniffer: { category: 'core', section: 'sniffer' },
  data: { category: 'data' },
  shortcuts: { category: 'shortcuts' },
  about: { category: 'about' }
}

function resolveTabParam(raw: string | null): {
  category: SettingsCategory | null
  section?: string
} {
  if (!raw) return { category: null }
  return LEGACY_TAB_MAP[raw] ?? { category: null }
}

interface CategoryItem {
  id: SettingsCategory
  group: 'network' | 'app'
  label: string
  subtitle?: string
  keywords: string[]
}

const CATEGORIES: ReadonlyArray<CategoryItem> = [
  {
    id: 'traffic',
    group: 'network',
    label: 'Traffic & Capture',
    subtitle: 'Tunnel, delay test, Wi-Fi rules',
    keywords: [
      'traffic',
      'tun',
      'tunnel',
      'virtual tunnel',
      'adapter',
      'stack',
      'gvisor',
      'auto-route',
      'strict-route',
      'mtu',
      'dns-hijack',
      'delay',
      'latency',
      'hot reload',
      'close connection',
      'ssid',
      'wifi'
    ]
  },
  {
    id: 'core',
    group: 'network',
    label: 'Core & DNS',
    subtitle: 'Kernel, ports, DNS, sniffer',
    keywords: [
      'core',
      'kernel',
      'mihomo',
      'smart',
      'lightgbm',
      'port',
      'mixed-port',
      'socks',
      'redir',
      'tproxy',
      'allow-lan',
      'lan',
      'ipv6',
      'secret',
      'external',
      'controller',
      'webui',
      'cpu',
      'startup',
      'work dir',
      'dns',
      'fake-ip',
      'nameserver',
      'fallback',
      'doh',
      'dot',
      'enhanced-mode',
      'hosts',
      'sniffer',
      'sniff',
      'tls',
      'http',
      'quic',
      'force-domain',
      'skip-domain'
    ]
  },
  {
    id: 'general',
    group: 'app',
    label: 'General & Window',
    subtitle: 'Language, theme, tray, startup',
    keywords: [
      'app',
      'general',
      'language',
      'theme',
      'css',
      'autostart',
      'start',
      'update',
      'tray',
      'dock',
      'floating',
      'window',
      'frame',
      'animation',
      'hardware',
      'env',
      'shell',
      'bash',
      'powershell',
      'proxy columns',
      'sider',
      'silent'
    ]
  },
  {
    id: 'data',
    group: 'app',
    label: 'Subscriptions & Sync',
    subtitle: 'Backup, WebDAV, user agent',
    keywords: [
      'data',
      'sync',
      'backup',
      'restore',
      'webdav',
      'gist',
      'github',
      'age',
      'encrypt',
      'user-agent',
      'subscription',
      'timeout',
      'yaml',
      'alias',
      'export',
      'import',
      'local'
    ]
  },
  {
    id: 'shortcuts',
    group: 'app',
    label: 'Shortcuts',
    keywords: ['shortcut', 'hotkey', 'keybinding']
  },
  {
    id: 'about',
    group: 'app',
    label: 'About & Diagnostics',
    subtitle: 'Updates, guide, diagnostics',
    keywords: [
      'about',
      'version',
      'reset',
      'check update',
      'guide',
      'restart core',
      'heap',
      'snapshot',
      'light mode',
      'quit',
      'logs',
      'network',
      'substore',
      'resources',
      'override',
      'github',
      'docs',
      'telegram'
    ]
  }
]

const SettingsHub: React.FC = () => {
  if (
    getReviewVersion() === 'new' &&
    new URLSearchParams(window.location.search).get('reviewCandidate') !== 'proxy-kind'
  ) {
    return <SettingsHubV2 />
  }
  return <MobileSettingsHub />
}

const MobileSettingsHub: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialResolved = resolveTabParam(searchParams.get('tab'))

  const [activeCategory, setActiveCategory] = useState<SettingsCategory | null>(
    initialResolved.category
  )
  const [targetSection, setTargetSection] = useState<string | undefined>(initialResolved.section)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    const raw = searchParams.get('tab')
    if (!raw) {
      setActiveCategory(null)
      return
    }
    const resolved = resolveTabParam(raw)
    setActiveCategory(resolved.category)
    if (resolved.section) {
      setTargetSection(resolved.section)
    }
  }, [searchParams])

  useEffect(() => {
    if (!targetSection) return
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`settings-section-${targetSection}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setTargetSection(undefined)
    }, 80)
    return () => window.clearTimeout(timer)
  }, [activeCategory, targetSection])

  const openCategory = (cat: SettingsCategory): void => {
    setActiveCategory(cat)
    setTargetSection(undefined)
    setSearchParams({ tab: cat }, { replace: true })
  }

  const handleBackToRoot = (): void => {
    setActiveCategory(null)
    setTargetSection(undefined)
    setSearchParams({}, { replace: true })
  }

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return CATEGORIES
    return CATEGORIES.filter(
      (cat) =>
        cat.label.toLowerCase().includes(q) ||
        (cat.subtitle ?? '').toLowerCase().includes(q) ||
        cat.keywords.some((kw) => kw.includes(q) || q.includes(kw))
    )
  }, [searchQuery])

  const activeCategoryMeta = CATEGORIES.find((c) => c.id === activeCategory) ?? null

  if (activeCategoryMeta) {
    return (
      <BasePage
        title={activeCategoryMeta.label}
        breadcrumb={{ parentLabel: 'Settings', onBack: handleBackToRoot }}
      >
        <motion.div
          key={activeCategoryMeta.id}
          initial={{ opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          data-review-target="settings-content"
          className="mobile-page space-y-4"
        >
          {activeCategoryMeta.id === 'traffic' && (
            <>
              <section id="settings-section-tun">
                <TunPage embedded={true} />
              </section>
              <section id="settings-section-traffic-behavior" className="w-full space-y-4">
                <MihomoConfig section="traffic" />
              </section>
            </>
          )}

          {activeCategoryMeta.id === 'core' && (
            <>
              <section id="settings-section-kernel" className="w-full space-y-4">
                <MihomoPage embedded={true} />
              </section>
              <section id="settings-section-core-lifecycle" className="w-full space-y-4">
                <MihomoConfig section="core" />
              </section>
              <section id="settings-section-dns">
                <DnsPage embedded={true} />
              </section>
              <section id="settings-section-sniffer">
                <SnifferPage embedded={true} />
              </section>
            </>
          )}

          {activeCategoryMeta.id === 'general' && (
            <div className="w-full space-y-4">
              <GeneralConfig />
              <MihomoConfig section="app" />
            </div>
          )}

          {activeCategoryMeta.id === 'data' && (
            <div className="w-full space-y-4">
              <MihomoConfig section="data" />
              <WebdavConfig />
              <LocalBackupConfig />
            </div>
          )}

          {activeCategoryMeta.id === 'shortcuts' && (
            <div className="w-full space-y-4">
              <ShortcutConfig />
            </div>
          )}

          {activeCategoryMeta.id === 'about' && (
            <div className="w-full space-y-4">
              <Actions />

              <SettingCard title="Tools & Utilities">
                <SettingItem title="Kernel Logs" divider>
                  <button
                    type="button"
                    onClick={() => navigate('/logs')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <LuTerminal className="size-3.5" />
                    <span>Open</span>
                  </button>
                </SettingItem>
                <SettingItem title="Network & Egress IP" divider>
                  <button
                    type="button"
                    onClick={() => navigate('/network')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <LuGlobe className="size-3.5" />
                    <span>Open</span>
                  </button>
                </SettingItem>
                <SettingItem title="Sub-Store" divider>
                  <button
                    type="button"
                    onClick={() => navigate('/substore')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <LuLayers className="size-3.5" />
                    <span>Open</span>
                  </button>
                </SettingItem>
                <SettingItem title="Geo Resources" divider>
                  <button
                    type="button"
                    onClick={() => navigate('/resources')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <LuCompass className="size-3.5" />
                    <span>Open</span>
                  </button>
                </SettingItem>
                <SettingItem title="Override Scripts & Rules">
                  <button
                    type="button"
                    onClick={() => navigate('/override')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <LuFileCode className="size-3.5" />
                    <span>Open</span>
                  </button>
                </SettingItem>
              </SettingCard>

              <SettingCard title="Links">
                <SettingItem title="Documentation" divider>
                  <button
                    type="button"
                    onClick={() => window.open('https://mihomo.party')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                  >
                    <CgWebsite className="size-3.5" />
                    <span>mihomo.party</span>
                  </button>
                </SettingItem>
                <SettingItem title="GitHub Repository" divider>
                  <button
                    type="button"
                    onClick={() => window.open('https://github.com/mihomo-party-org/clash-party')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                  >
                    <IoLogoGithub className="size-3.5" />
                    <span>Open</span>
                  </button>
                </SettingItem>
                <SettingItem title="Telegram Community">
                  <button
                    type="button"
                    onClick={() => window.open('https://t.me/clash_party')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                  >
                    <FaTelegramPlane className="size-3.5" />
                    <span>Open</span>
                  </button>
                </SettingItem>
              </SettingCard>
            </div>
          )}
        </motion.div>
      </BasePage>
    )
  }

  const networkCategories = filteredCategories.filter((c) => c.group === 'network')
  const appCategories = filteredCategories.filter((c) => c.group === 'app')
  const renderCategoryGroup = (
    title: string,
    items: ReadonlyArray<CategoryItem>
  ): React.JSX.Element | null => {
    if (items.length === 0) return null
    return (
      <section className="space-y-2">
        <div className="mobile-section-label">{title}</div>
        <div className="mobile-inset-card divide-y divide-divider/55 overflow-hidden">
          {items.map((cat) => (
            <button
              key={cat.id}
              type="button"
              data-review-settings-tab={cat.id}
              onClick={() => openCategory(cat.id)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-content2/45 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium leading-snug text-foreground">
                  {cat.label}
                </div>
                {cat.subtitle && (
                  <div className="row-secondary mt-0.5 truncate">{cat.subtitle}</div>
                )}
              </div>
              <LuChevronRight className="size-4 shrink-0 text-default-400" />
            </button>
          ))}
        </div>
      </section>
    )
  }

  const settingsHeader = (
    <div className="page-toolbar app-nodrag">
      <InlineSearchButton
        open={searchOpen}
        onOpenChange={setSearchOpen}
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder="Search settings..."
        ariaLabel="Search settings"
      />
    </div>
  )

  return (
    <BasePage title="Settings" header={settingsHeader}>
      <div className="mobile-page space-y-4" data-review-target="settings-content">
        {renderCategoryGroup('Network & Core', networkCategories)}
        {renderCategoryGroup('App, Sync & Diagnostics', appCategories)}

        {filteredCategories.length === 0 && (
          <div className="px-4 py-10 text-center space-y-1.5">
            <div className="empty-state-title">No matching settings</div>
            <div className="empty-state-copy">No settings matched &quot;{searchQuery}&quot;.</div>
          </div>
        )}

        {/* Quiet App Metadata Footer */}
        {!searchQuery.trim() && (
          <footer className="flex items-center justify-between gap-3 px-2 pt-1 text-2xs text-default-500">
            <span>Clash Neo v{version.replace(/^v/i, '')}</span>
          </footer>
        )}
      </div>
    </BasePage>
  )
}

export default SettingsHub
