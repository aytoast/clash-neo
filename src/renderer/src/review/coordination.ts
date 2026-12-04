export interface ReviewFocusController {
  update: (roots: readonly HTMLElement[]) => void
  dispose: () => void
}

/** Dims sibling branches in place; supply all active roots, including portals. */
export function createReviewFocus(container: HTMLElement, opacity = '0.2'): ReviewFocusController {
  let muted = new Set<HTMLElement>()
  const previous = new Map<HTMLElement, string | null>()

  function restore(element: HTMLElement): void {
    element.removeAttribute('data-review-pipeline-muted')
    const value = previous.get(element)
    if (value === null || value === undefined) {
      element.style.removeProperty('--review-focus-opacity')
    } else {
      element.style.setProperty('--review-focus-opacity', value)
    }
    previous.delete(element)
  }

  function update(roots: readonly HTMLElement[]): void {
    const paths = new Set<HTMLElement>()
    const activeRoots = new Set(roots.filter((root) => container.contains(root)))
    for (const root of roots) {
      if (!container.contains(root)) continue
      for (
        let element: HTMLElement | null = root;
        element && element !== container;
        element = element.parentElement
      ) {
        paths.add(element)
      }
    }
    const next = new Set<HTMLElement>()
    if (paths.size) {
      const walk = (parent: HTMLElement): void => {
        for (const child of Array.from(parent.children)) {
          const elementClass = container.ownerDocument.defaultView?.HTMLElement
          if (!elementClass || !(child instanceof elementClass)) continue
          if (activeRoots.has(child)) continue
          if (paths.has(child)) walk(child)
          else next.add(child)
        }
      }
      walk(container)
    }
    for (const element of next) {
      if (!muted.has(element)) {
        previous.set(element, element.style.getPropertyValue('--review-focus-opacity') || null)
        element.style.setProperty('--review-focus-opacity', opacity)
        element.setAttribute('data-review-pipeline-muted', '')
      }
    }
    for (const element of muted) {
      if (!next.has(element)) restore(element)
    }
    muted = next
  }

  return {
    update,
    dispose(): void {
      for (const element of muted) restore(element)
      muted.clear()
    }
  }
}

export interface ReviewActionQueue<Action> {
  enqueue: (action: Action) => Promise<void>
  reset: () => void
  dispose: () => void
}

/** Serializes mapped peer actions and invalidates pending work on navigation or replay. */
export function createReviewActionQueue<Action>(
  apply: (action: Action, signal: AbortSignal) => Promise<void>
): ReviewActionQueue<Action> {
  let controller = new AbortController()
  let tail = Promise.resolve()

  return {
    enqueue(action: Action): Promise<void> {
      const signal = controller.signal
      const task = tail.then(async () => {
        if (!signal.aborted) await apply(action, signal)
      })
      tail = task.catch(() => {})
      return task
    },
    reset(): void {
      controller.abort()
      controller = new AbortController()
      tail = Promise.resolve()
    },
    dispose(): void {
      controller.abort()
    }
  }
}
