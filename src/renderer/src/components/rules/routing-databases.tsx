import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LuChevronRight, LuDatabase } from 'react-icons/lu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { GEO_SOURCE_DEFS, type GeoSourceKey } from '@renderer/utils/sources'
import EditGeoSourceModal from './edit-geo-source-modal'

const descriptions: Record<GeoSourceKey, [string, string]> = {
  geoip: ['IP regions in DAT format', 'IP 地区数据，DAT 格式'],
  geosite: ['Domain lists by service or region', '按服务或地区分类的域名列表'],
  mmdb: ['IP regions in MMDB format', 'IP 地区数据，MMDB 格式'],
  asn: ['Network numbers for IP addresses', 'IP 所属网络的自治系统号']
}

export default function RoutingDatabases() {
  const { i18n } = useTranslation()
  const zh = i18n.language.startsWith('zh')
  const [editing, setEditing] = useState<GeoSourceKey | null>(null)
  const title = zh ? '数据库' : 'Databases'

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-foreground hover:bg-default-100 data-[state=open]:bg-default-100"
          >
            <LuDatabase aria-hidden className="size-3.5" />
            {title}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          aria-label={title}
          className="w-64 max-w-[calc(100vw-2rem)]"
        >
          {GEO_SOURCE_DEFS.map(({ key, label }) => (
            <DropdownMenuItem
              key={key}
              onSelect={() => setEditing(key)}
              className="justify-between p-2.5"
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">
                  {descriptions[key][zh ? 1 : 0]}
                </span>
              </span>
              <LuChevronRight aria-hidden className="size-4 text-muted-foreground" />
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {editing && <EditGeoSourceModal kind={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
