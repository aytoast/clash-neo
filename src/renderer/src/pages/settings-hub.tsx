import React, { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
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
import { useResizableSidebar } from '@renderer/hooks/use-resizable-sidebar'
import { getReviewVersion } from '@renderer/review/version'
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
  const reducedMotion = useReducedMotion()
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

  const {
    width: settingsSidebarWidth,
    isResizing: isResizingSettingsSidebar,
    onPointerDownResize: onResizeSettingsSidebar,
    onResetWidth: onResetSettingsSidebarWidth
  } = useResizableSidebar({
    storageKey: 'clash-neo-settings-sidebar-width',
    defaultWidth: 192,
    minWidth: 152,
    maxWidth: 280
  })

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
  const desktopCategoryId: SettingsCategory =
    activeCategory ?? filteredCategories[0]?.id ?? 'traffic'
  const desktopCategoryMeta = CATEGORIES.find((c) => c.id === desktopCategoryId) ?? CATEGORIES[0]

  const renderCategoryBody = (catId: SettingsCategory): React.JSX.Element => {
    switch (catId) {
      case 'traffic':
        return (
          <div className="space-y-2.5">
            <section id="settings-section-tun">
              <TunPage embedded={true} />
            </section>
            <section id="settings-section-traffic-behavior" className="w-full space-y-2.5">
              <MihomoConfig section="traffic" />
            </section>
          </div>
        )
      case 'core':
        return (
          <div className="space-y-2.5">
            <section id="settings-section-kernel" className="w-full space-y-2.5">
              <MihomoPage embedded={true} />
            </section>
            <section id="settings-section-core-lifecycle" className="w-full space-y-2.5">
              <MihomoConfig section="core" />
            </section>
            <section id="settings-section-dns">
              <DnsPage embedded={true} />
            </section>
            <section id="settings-section-sniffer">
              <SnifferPage embedded={true} />
            </section>
          </div>
        )
      case 'general':
        return (
          <div className="w-full space-y-2.5">
            <GeneralConfig />
            <MihomoConfig section="app" />
          </div>
        )
      case 'data':
        return (
          <div className="w-full space-y-2.5">
            <MihomoConfig section="data" />
            <WebdavConfig />
            <LocalBackupConfig />
          </div>
        )
      case 'shortcuts':
        return (
          <div className="w-full space-y-2.5">
            <ShortcutConfig />
          </div>
        )
      case 'about':
        return (
          <div className="w-full space-y-2.5">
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
              <SettingItem title="GitHub Repository">
                <button
                  type="button"
                  onClick={() => window.open('https://github.com/clash-neo/clash-neo')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  <IoLogoGithub className="size-3.5" />
                  <span>clash-neo/clash-neo</span>
                </button>
              </SettingItem>
            </SettingCard>
          </div>
        )
    }
  }

  const networkCategories = filteredCategories.filter((c) => c.group === 'network')
  const appCategories = filteredCategories.filter((c) => c.group === 'app')
  const renderCategoryGroup = (
    title: string,
    items: ReadonlyArray<CategoryItem>,
    selectedId?: SettingsCategory
  ): React.JSX.Element | null => {
    if (items.length === 0) return null
    const isRail = Boolean(selectedId)
    return (
      <section className="space-y-1">
        <div className={`mobile-section-label ${isRail ? 'px-2' : ''}`}>{title}</div>
        <div
          className={
            isRail ? 'space-y-0.5' : 'mobile-inset-card divide-y divide-divider/45 overflow-hidden'
          }
        >
          {items.map((cat) => {
            const isSelected = selectedId === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                data-review-settings-tab={cat.id}
                aria-current={isSelected ? 'true' : undefined}
                onClick={() => openCategory(cat.id)}
                className={
                  isRail
                    ? `flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors focus-visible:ring-1 focus-visible:ring-primary ${
                        isSelected
                          ? 'bg-content2 font-medium text-foreground'
                          : 'text-default-600 hover:bg-content2/55 hover:text-foreground'
                      }`
                    : `flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                        isSelected ? 'bg-content2 text-foreground' : 'hover:bg-content2/45'
                      }`
                }
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium leading-tight text-foreground">
                    {cat.label}
                  </div>
                </div>
                {!isRail && <LuChevronRight className="size-3.5 shrink-0 text-default-400" />}
              </button>
            )
          })}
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
    <BasePage
      title={activeCategoryMeta ? activeCategoryMeta.label : 'Settings'}
      breadcrumb={
        activeCategoryMeta
          ? { parentLabel: 'Settings', onBack: handleBackToRoot, mobileOnly: true }
          : undefined
      }
      header={
        <div className={activeCategoryMeta ? 'hidden @[560px]:flex' : 'flex'}>{settingsHeader}</div>
      }
      scrollable={false}
    >
      {/* Compact Drill-Down View (< 700px) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto custom-scrollbar @[560px]:hidden">
        {activeCategoryMeta ? (
          <motion.div
            key={activeCategoryMeta.id}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, transform: 'translateX(12px)' }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, transform: 'translateX(0px)' }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            data-review-target="settings-content"
            className="mobile-page space-y-2.5"
          >
            {renderCategoryBody(activeCategoryMeta.id)}
          </motion.div>
        ) : (
          <div className="mobile-page space-y-2.5" data-review-target="settings-content">
            {renderCategoryGroup('Network & Core', networkCategories)}
            {renderCategoryGroup('App, Sync & Diagnostics', appCategories)}

            {filteredCategories.length === 0 && (
              <div className="px-4 py-10 text-center space-y-1.5">
                <div className="empty-state-title">No matching settings</div>
                <div className="empty-state-copy">
                  No settings matched &quot;{searchQuery}&quot;.
                </div>
              </div>
            )}

            {!searchQuery.trim() && (
              <footer className="flex items-center justify-between gap-3 px-1 pt-0.5 font-mono text-2xs text-default-500">
                <span>Clash Neo v{version.replace(/^v/i, '')}</span>
              </footer>
            )}
          </div>
        )}
      </div>

      {/* Desktop Master-Detail Split View (>= 700px) */}
      <div
        data-review-target="settings-content"
        className={`disclosure-enter hidden @[560px]:flex min-h-0 flex-1 overflow-hidden border-t border-divider ${isResizingSettingsSidebar ? 'select-none' : ''}`}
      >
        <div
          style={{ width: `${settingsSidebarWidth}px` }}
          className="relative shrink-0 overflow-y-auto custom-scrollbar border-r border-divider/55 bg-content1/30 p-2 space-y-3"
        >
          {renderCategoryGroup('Network & Core', networkCategories, desktopCategoryId)}
          {renderCategoryGroup('App, Sync & Diagnostics', appCategories, desktopCategoryId)}

          {filteredCategories.length === 0 && (
            <div className="px-2 py-6 text-center text-xs text-default-500">
              No settings matched &quot;{searchQuery}&quot;.
            </div>
          )}

          {!searchQuery.trim() && (
            <footer className="px-2 pt-0.5 font-mono text-2xs text-default-500">
              <span>Clash Neo v{version.replace(/^v/i, '')}</span>
            </footer>
          )}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize settings sidebar"
            title="Drag to resize sidebar (double-click to reset)"
            onPointerDown={onResizeSettingsSidebar}
            onDoubleClick={onResetSettingsSidebarWidth}
            className="absolute inset-y-0 -right-1 z-20 w-2 cursor-col-resize transition-colors hover:bg-primary/35 active:bg-primary/50"
          />
        </div>

        <div className="min-w-0 flex-1 overflow-y-auto custom-scrollbar px-4 py-3">
          {filteredCategories.length === 0 ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center space-y-1.5">
              <div className="empty-state-title">No matching settings</div>
              <div className="empty-state-copy">No settings matched &quot;{searchQuery}&quot;.</div>
            </div>
          ) : (
            <div className="w-full max-w-4xl space-y-2.5">
              <div className="border-b border-divider/50 pb-1.5">
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  {desktopCategoryMeta.label}
                </h2>
              </div>
              {renderCategoryBody(desktopCategoryId)}
            </div>
          )}
        </div>
      </div>
    </BasePage>
  )
}

export default SettingsHub
