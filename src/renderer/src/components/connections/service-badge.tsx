import { RiGamepadFill, RiOpenaiFill } from 'react-icons/ri'
import {
  SiClaude,
  SiDiscord,
  SiGithub,
  SiGoogle,
  SiSpotify,
  SiTiktok,
  SiTelegram,
  SiXiaohongshu,
  SiYoutube
} from 'react-icons/si'
import type { IconType } from 'react-icons'
import type { ServiceMatch } from '../../utils/service-attribution'

const marks: Record<string, [IconType, string]> = {
  chatgpt: [RiOpenaiFill, 'text-[#079975] dark:text-[#43ccb0]'],
  openai: [RiOpenaiFill, 'text-foreground'],
  'openai-api': [RiOpenaiFill, 'text-foreground'],
  lilith: [RiGamepadFill, 'text-indigo-500'],
  claude: [SiClaude, 'text-orange-600'],
  github: [SiGithub, 'text-foreground'],
  google: [SiGoogle, 'text-blue-500'],
  discord: [SiDiscord, 'text-indigo-500'],
  youtube: [SiYoutube, 'text-red-500'],
  douyin: [SiTiktok, 'text-foreground'],
  spotify: [SiSpotify, 'text-green-500'],
  telegram: [SiTelegram, 'text-sky-500'],
  xiaohongshu: [SiXiaohongshu, 'text-rose-500']
}

export function ServiceName({ service }: { service: ServiceMatch }) {
  const mark = marks[service.id]
  const Icon = mark?.[0]
  return (
    <>
      {Icon ? (
        <Icon aria-hidden className={'size-4 shrink-0 ' + mark[1]} />
      ) : (
        <span
          aria-hidden
          className="flex size-4 shrink-0 items-center justify-center rounded bg-default-100 text-2xs font-semibold"
        >
          {service.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="truncate">{service.name}</span>
    </>
  )
}
