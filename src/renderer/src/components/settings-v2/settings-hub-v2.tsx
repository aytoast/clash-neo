import React, { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import BasePage from '@renderer/components/base/base-page'
import { InlineSearchButton } from '@renderer/components/base/inline-search-button'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { LuSettings, LuCpu, LuNetwork, LuDatabase } from 'react-icons/lu'
import { IoLogoGithub } from 'react-icons/io5'
import { FaTelegramPlane } from 'react-icons/fa'
import { CgWebsite } from 'react-icons/cg'
import { useSearchParams } from 'react-router-dom'
import MihomoPage from '@renderer/pages/mihomo'
import TunPage from '@renderer/pages/tun'
import DnsPage from '@renderer/pages/dns'
import SnifferPage from '@renderer/pages/sniffer'
import ShortcutConfig from '@renderer/components/settings/shortcut-config'
import StartupUpdateConfig from './startup-update-config'
import AppearanceConfig from './appearance-config'
import TrayFloatingConfig from './tray-floating-config'
import ShellEnvConfig from './shell-env-config'
import AboutConfig from './about-config'
import TrafficBehaviorConfig from './traffic-behavior-config'
import CoreOptionsConfig from './core-options-config'
import SubscriptionConfig from './subscription-config'
import BackupSyncConfig from './backup-sync-config'

type SettingsTab = 'app' | 'traffic' | 'core' | 'data'

const LEGACY_TAB_MAP: Record<string, { tab: SettingsTab; section?: string }> = {
  app: { tab: 'app' },
  general: { tab: 'app' },
  traffic: { tab: 'traffic' },
  tun: { tab: 'traffic', section: 'tun' },
  core: { tab: 'core' },
  kernel: { tab: 'core', section: 'kernel' },
  dns: { tab: 'core', section: 'dns' },
  sniffer: { tab: 'core', section: 'sniffer' },
  data: { tab: 'data' }
}

const resolveTabParam = (raw: string | null): { tab: SettingsTab; section?: string } => {
  if (!raw) return { tab: 'app' }
  return LEGACY_TAB_MAP[raw] ?? { tab: 'app' }
}

interface SearchEntry {
  tab: SettingsTab
  sectionId: string
  terms: string[]
}

const SETTINGS_SEARCH_INDEX: SearchEntry[] = [
  {
    tab: 'app',
    sectionId: 'v2-startup-updates',
    terms: ['language', 'autostart', 'update', 'silent update', 'github proxy', 'auto quit']
  },
  {
    tab: 'app',
    sectionId: 'v2-appearance',
    terms: [
      'theme',
      'dark',
      'light',
      'css',
      'proxy columns',
      'window frame',
      'hardware acceleration'
    ]
  },
  {
    tab: 'app',
    sectionId: 'v2-tray-floating',
    terms: ['tray', 'dock', 'floating', 'silent start', 'traffic', 'custom tray icon']
  },
  {
    tab: 'app',
    sectionId: 'v2-shell-env',
    terms: ['env', 'shell', 'bash', 'powershell', 'cmd', 'fish', 'nushell']
  },
  {
    tab: 'app',
    sectionId: 'v2-shortcuts',
    terms: ['shortcut', 'hotkey', 'keybinding']
  },
  {
    tab: 'app',
    sectionId: 'v2-about',
    terms: ['version', 'about', 'reset', 'check update']
  },
  {
    tab: 'traffic',
    sectionId: 'v2-tun',
    terms: ['tun', 'adapter', 'stack', 'gvisor', 'auto-route', 'strict-route', 'mtu', 'dns-hijack']
  },
  {
    tab: 'traffic',
    sectionId: 'v2-traffic-behavior',
    terms: ['delay', 'latency', 'hot reload', 'close connection']
  },
  {
    tab: 'traffic',
    sectionId: 'v2-traffic-behavior',
    terms: ['ssid', 'wifi', 'automation']
  },
  {
    tab: 'core',
    sectionId: 'v2-kernel',
    terms: [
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
      'webui'
    ]
  },
  {
    tab: 'core',
    sectionId: 'v2-core-options',
    terms: ['cpu', 'priority']
  },
  {
    tab: 'core',
    sectionId: 'v2-dns',
    terms: ['dns', 'fake-ip', 'nameserver', 'fallback', 'doh', 'dot', 'enhanced-mode', 'hosts']
  },
  {
    tab: 'core',
    sectionId: 'v2-sniffer',
    terms: ['sniffer', 'sniff', 'tls', 'http', 'quic', 'force-domain', 'skip-domain']
  },
  {
    tab: 'data',
    sectionId: 'v2-subscriptions',
    terms: [
      'subscription',
      'auto update profile',
      'user-agent',
      'timeout',
      'yaml',
      'alias',
      'parser'
    ]
  },
  {
    tab: 'data',
    sectionId: 'v2-backup-sync',
    terms: ['backup', 'restore', 'sync', 'local', 'webdav', 'gist', 'github', 'age', 'encrypt']
  }
]

const SettingsHubV2: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialResolved = resolveTabParam(searchParams.get('tab'))

  const [tab, setTab] = useState<SettingsTab>(initialResolved.tab)
  const [targetSection, setTargetSection] = useState<string | undefined>(initialResolved.section)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  const searchResult = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query)
      return { counts: {} as Partial<Record<SettingsTab, number>>, firstSection: undefined }
    const counts: Partial<Record<SettingsTab, number>> = {}
    let bestTab: SettingsTab | undefined
    let bestCount = 0
    let firstSection: string | undefined

    for (const entry of SETTINGS_SEARCH_INDEX) {
      const matched = entry.terms.filter((kw) => kw.includes(query) || query.includes(kw)).length
      if (matched > 0) {
        counts[entry.tab] = (counts[entry.tab] ?? 0) + matched
        if ((counts[entry.tab] ?? 0) > bestCount) {
          bestCount = counts[entry.tab] ?? 0
          bestTab = entry.tab
        }
        if (!firstSection && entry.tab === bestTab) {
          firstSection = entry.sectionId
        }
      }
    }
    return { counts, bestTab, firstSection }
  }, [searchQuery])

  useEffect(() => {
    if (searchResult.bestTab) {
      setTab(searchResult.bestTab)
      if (searchResult.firstSection) {
        const el = document.getElementById(searchResult.firstSection)
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
  }, [searchResult.bestTab, searchResult.firstSection])

  useEffect(() => {
    const raw = searchParams.get('tab')
    if (!raw) return
    const resolved = resolveTabParam(raw)
    if (resolved.tab !== tab) {
      setTab(resolved.tab)
    }
    if (resolved.section) {
      setTargetSection(resolved.section)
    }
  }, [searchParams, tab])

  useEffect(() => {
    if (!targetSection) return
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`settings-section-${targetSection}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setTargetSection(undefined)
    }, 60)
    return () => window.clearTimeout(timer)
  }, [tab, targetSection])

  const handleSelectTab = (newTab: SettingsTab): void => {
    setTab(newTab)
    setTargetSection(undefined)
    setSearchParams({ tab: newTab }, { replace: true })
  }

  const tabs: { key: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { key: 'app', label: 'App', icon: <LuSettings className="text-xs" /> },
    { key: 'traffic', label: 'Traffic', icon: <LuNetwork className="text-xs" /> },
    { key: 'core', label: 'Core & Network', icon: <LuCpu className="text-xs" /> },
    { key: 'data', label: 'Data & Sync', icon: <LuDatabase className="text-xs" /> }
  ]

  const toolbarHeader = (
    <div className="flex items-center gap-1.5 app-nodrag" data-review-target="settings-tabs">
      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md border border-divider bg-content1/80">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            data-review-settings-tab={t.key}
            onClick={() => handleSelectTab(t.key)}
            className={`relative inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs rounded-sm whitespace-nowrap transition-[color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${
              tab === t.key
                ? 'text-primary font-semibold'
                : 'text-default-500 hover:text-foreground hover:bg-content2/50 font-medium'
            }`}
          >
            {tab === t.key && (
              <motion.span
                layoutId="settings-tab-pill-v2"
                transition={{ type: 'spring', duration: 0.25, bounce: 0.12 }}
                className="absolute inset-0 rounded-sm bg-primary/15 -z-0"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {t.icon}
              <span>{t.label}</span>
              {searchResult.counts[t.key] && (
                <Badge className="h-3.5 rounded-full border-transparent bg-primary/20 px-1 py-0 text-2xs font-semibold text-primary">
                  {searchResult.counts[t.key]}
                </Badge>
              )}
            </span>
          </button>
        ))}
      </div>

      <InlineSearchButton
        compact
        open={searchOpen}
        onOpenChange={setSearchOpen}
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder="Search settings..."
        ariaLabel="Search settings"
      />

      <div className="w-[1px] h-3.5 bg-divider/60 mx-0.5 shrink-0" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Docs"
            className="size-7 text-default-500 hover:text-foreground"
            onClick={() => window.open('https://mihomo.party')}
          >
            <CgWebsite className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Docs</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="GitHub"
            className="size-7 text-default-500 hover:text-foreground"
            onClick={() => window.open('https://github.com/mihomo-party-org/clash-party')}
          >
            <IoLogoGithub className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>GitHub</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Telegram"
            className="size-7 text-default-500 hover:text-foreground"
            onClick={() => window.open('https://t.me/clash_party')}
          >
            <FaTelegramPlane className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Telegram</TooltipContent>
      </Tooltip>
    </div>
  )

  return (
    <BasePage title="Settings" header={toolbarHeader}>
      <div className="flex flex-col h-full w-full" data-review-target="settings-content">
        <div className="flex-1 overflow-y-auto">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          >
            {tab === 'app' && (
              <div className="w-full py-2 pb-4 space-y-2">
                <section id="v2-startup-updates">
                  <StartupUpdateConfig />
                </section>
                <section id="v2-appearance">
                  <AppearanceConfig />
                </section>
                <section id="v2-tray-floating">
                  <TrayFloatingConfig />
                </section>
                <section id="v2-shell-env">
                  <ShellEnvConfig />
                </section>
                <section id="v2-shortcuts">
                  <ShortcutConfig />
                </section>
                <section id="v2-about">
                  <AboutConfig />
                </section>
              </div>
            )}
            {tab === 'traffic' && (
              <div className="flex flex-col w-full py-2 pb-4 gap-2">
                <section id="v2-tun">
                  <TunPage embedded={true} />
                </section>
                <section id="v2-traffic-behavior" className="w-full space-y-2">
                  <TrafficBehaviorConfig />
                </section>
              </div>
            )}
            {tab === 'core' && (
              <div className="flex flex-col w-full py-2 pb-4 gap-2">
                <section id="v2-kernel">
                  <MihomoPage embedded={true} />
                </section>
                <section id="v2-core-options" className="w-full">
                  <CoreOptionsConfig />
                </section>
                <section id="v2-dns">
                  <DnsPage embedded={true} />
                </section>
                <section id="v2-sniffer">
                  <SnifferPage embedded={true} />
                </section>
              </div>
            )}
            {tab === 'data' && (
              <div className="w-full py-2 pb-4 space-y-2">
                <section id="v2-subscriptions">
                  <SubscriptionConfig />
                </section>
                <section id="v2-backup-sync">
                  <BackupSyncConfig />
                </section>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </BasePage>
  )
}

export default SettingsHubV2
