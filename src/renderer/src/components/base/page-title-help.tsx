import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { LuCircleHelp } from 'react-icons/lu'
import { useTranslation } from 'react-i18next'

export default function PageTitleHelp({
  title,
  kind
}: {
  title: string
  kind: 'sources' | 'proxies' | 'rules'
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 align-middle">
      <span className="truncate">{title}</span>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="page-icon-button-quiet app-nodrag shrink-0 text-default-500 hover:bg-content2/80 hover:text-foreground"
            aria-label={t('relationships.helpLabel', { title })}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            <LuCircleHelp className="size-3.5" aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="bottom"
          align="start"
          sideOffset={6}
          className="max-w-72 leading-relaxed"
        >
          {t(`relationships.${kind}`)}
        </TooltipContent>
      </Tooltip>
    </span>
  )
}
