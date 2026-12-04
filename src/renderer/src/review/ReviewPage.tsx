import React, { useEffect, useRef, useState } from 'react'
import { ReviewPipeline } from './ReviewPipeline'
import { createReviewFocus } from './coordination'

const items = [
  {
    id: 'proxy-groups-and-nodes',
    description: 'Distinguish groups from nodes and separate opening a group from selecting it.'
  }
]

const ReviewPage: React.FC = () => {
  const [generation, setGeneration] = useState(0)
  const frames = useRef<Record<string, HTMLIFrameElement | null>>({})
  const cleanups = useRef<Record<string, () => void>>({})
  const syncing = useRef(false)

  useEffect(() => {
    const stage = document.querySelector<HTMLElement>('.review-pipeline-stage')
    if (!stage) return
    const update = (): void => {
      stage.style.setProperty(
        '--review-app-scale',
        String(Math.min(stage.clientWidth / 410, stage.clientHeight / 780, 1))
      )
    }
    const observer = new ResizeObserver(update)
    observer.observe(stage)
    update()
    return () => {
      observer.disconnect()
      Object.values(cleanups.current).forEach((cleanup) => cleanup())
      cleanups.current = {}
    }
  }, [])

  const prepareFrame = (version: 'current' | 'new'): void => {
    cleanups.current[version]?.()
    const doc = frames.current[version]?.contentDocument
    if (!doc?.body) return
    const style = doc.createElement('style')
    style.textContent = '[data-review-pipeline-muted]{opacity:var(--review-focus-opacity,.2)}'
    doc.head.appendChild(style)
    const focus = createReviewFocus(doc.body)
    const updateFocus = (): void => {
      const roots = Array.from(
        doc.querySelectorAll<HTMLElement>(
          '.page-header, [data-review-target="proxy-list"], [aria-label="Source filters"], [data-radix-popper-content-wrapper], [role="dialog"], [role="menu"]'
        )
      )
      if (roots.length) focus.update(roots)
    }
    const observer = new MutationObserver(updateFocus)
    observer.observe(doc.body, { childList: true, subtree: true })
    updateFocus()

    const mirror = (target: HTMLElement | null): void => {
      if (syncing.current) return
      const peer = frames.current[version === 'new' ? 'current' : 'new']?.contentDocument
      if (!target || !peer) return
      const region = target.closest<HTMLElement>('[data-review-select-region]')
      const row = target.closest<HTMLElement>('[data-review-option][data-review-parent]')
      const header = target.closest<HTMLElement>('[data-review-group-header]')
      let match: HTMLElement | null = null
      if (region) {
        match =
          Array.from(peer.querySelectorAll<HTMLElement>('[data-review-select-region]')).find(
            (element) => element.dataset.reviewSelectRegion === region.dataset.reviewSelectRegion
          ) ?? null
      } else if (row) {
        const openButton = target.closest<HTMLElement>('[data-review-open-option]')
        if (target.closest('button') && !openButton) return
        const peerRow = Array.from(peer.querySelectorAll<HTMLElement>('[data-review-option]')).find(
          (element) =>
            element.dataset.reviewOption === row.dataset.reviewOption &&
            element.dataset.reviewParent === row.dataset.reviewParent
        )
        match = openButton
          ? (Array.from(peer.querySelectorAll<HTMLElement>('[data-review-open-option]')).find(
              (element) => element.dataset.reviewOpenOption === openButton.dataset.reviewOpenOption
            ) ?? null)
          : (peerRow ?? null)
      } else if (
        header &&
        (!target.closest('button') || target.closest('[data-review-expand-group]'))
      ) {
        const expandButton = target.closest<HTMLElement>('[data-review-expand-group]')
        match = expandButton
          ? (Array.from(peer.querySelectorAll<HTMLElement>('[data-review-expand-group]')).find(
              (element) =>
                element.dataset.reviewExpandGroup === expandButton.dataset.reviewExpandGroup
            ) ?? null)
          : (Array.from(peer.querySelectorAll<HTMLElement>('[data-review-group-header]')).find(
              (element) => element.dataset.reviewGroupHeader === header.dataset.reviewGroupHeader
            ) ?? null)
      }
      if (match) {
        syncing.current = true
        match.click()
        syncing.current = false
      }
    }
    const click = (event: MouseEvent): void => {
      if (event.isTrusted) mirror(event.target as HTMLElement | null)
    }
    const keydown = (event: KeyboardEvent): void => {
      if (!event.isTrusted || (event.key !== 'Enter' && event.key !== ' ')) return
      const target = event.target as HTMLElement | null
      if (
        target?.matches(
          '[role="button"][data-review-option], [role="button"][data-review-group-header]'
        )
      ) {
        mirror(target)
      }
    }
    doc.addEventListener('click', click, true)
    doc.addEventListener('keydown', keydown, true)
    cleanups.current[version] = () => {
      observer.disconnect()
      focus.dispose()
      doc.removeEventListener('click', click, true)
      doc.removeEventListener('keydown', keydown, true)
      style.remove()
    }
  }

  const frame = (version: 'current' | 'new'): React.JSX.Element => (
    <iframe
      key={`${version}-${generation}`}
      ref={(element) => {
        frames.current[version] = element
      }}
      title={`${version === 'current' ? 'Current' : 'New'} proxies`}
      src={`/?data=demo&reviewBaseline=latest&reviewCandidate=proxy-kind&reviewVersion=${version}#/proxies`}
      onLoad={() => prepareFrame(version)}
    />
  )

  return (
    <ReviewPipeline
      items={items}
      index={0}
      onNavigate={() => {}}
      current={frame('current')}
      proposed={frame('new')}
      onReplay={() => setGeneration((value) => value + 1)}
    />
  )
}

export default ReviewPage
