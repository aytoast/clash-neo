import path from 'node:path'
import type { LocalSubscriptionOptions } from '../../shared/local-config'

type Handler = (...args: unknown[]) => unknown | Promise<unknown>
interface Dependencies {
  chooseFile: () => string[] | undefined
  addProfileItem: (
    item: Partial<IProfileItem>,
    options?: LocalSubscriptionOptions
  ) => Promise<unknown>
  getProfileItem: (id: string) => Promise<IProfileItem | undefined>
  existing: Record<string, Handler>
}

/** Adapt the preview to the application's existing source operations. */
export function createPreviewHandlers(deps: Dependencies): Record<string, Handler> & {
  selectSourceFile: () => { sourcePath: string; name: string } | null
  addProfileItem: (value: unknown, sourceOptions?: unknown) => Promise<unknown>
} {
  const selectedPaths = new Set<string>()
  const importingPaths = new Set<string>()
  const pathKey = (value: string): string => {
    const absolute = path.resolve(value)
    return process.platform === 'win32' ? absolute.toLowerCase() : absolute
  }
  return {
    ...deps.existing,
    previewStatus: () => ({ ready: true, protocol: 1 }),
    updateProfileItem: async (value: unknown, options?: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid source')
      const item = value as Partial<IProfileItem>
      if (typeof item.id !== 'string' || !item.id) throw new Error('Invalid source')
      const current = await deps.getProfileItem(item.id)
      if (!current || current.type !== item.type || current.sourcePath !== item.sourcePath)
        throw new Error('Source is unavailable')
      if (typeof deps.existing.updateProfileItem !== 'function')
        throw new Error('Source editing is unavailable')
      return deps.existing.updateProfileItem(value, options)
    },
    selectSourceFile: () => {
      const selected = deps.chooseFile()?.[0]
      if (!selected) return null
      selectedPaths.add(pathKey(selected))
      return { sourcePath: selected, name: path.basename(selected) }
    },
    addProfileItem: async (value: unknown, sourceOptions?: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid source')
      if (
        sourceOptions !== undefined &&
        (!sourceOptions || typeof sourceOptions !== 'object' || Array.isArray(sourceOptions))
      )
        throw new Error('Invalid source options')
      const item = { ...value } as Partial<IProfileItem>
      const options = sourceOptions as LocalSubscriptionOptions | undefined
      if (item.id) {
        const current = await deps.getProfileItem(item.id)
        if (!current || options) throw new Error('Source is unavailable')
        return deps.addProfileItem(current)
      }
      if (item.type === 'local') {
        if (typeof item.sourcePath !== 'string' || !selectedPaths.has(pathKey(item.sourcePath)))
          throw new Error('Select the original file first')
        const key = pathKey(item.sourcePath)
        if (importingPaths.has(key)) throw new Error('File import already in progress')
        importingPaths.add(key)
        delete item.file
        try {
          const result = await deps.addProfileItem(item, {
            ...options,
            mode: 'nodes',
            requireLinkedFile: true
          })
          selectedPaths.delete(key)
          return result
        } finally {
          importingPaths.delete(key)
        }
      }
      if (item.type !== 'remote' || typeof item.url !== 'string' || !item.url.trim())
        throw new Error('Invalid source URL')
      return deps.addProfileItem(
        { ...item, useProxy: item.useProxy ?? true },
        { ...options, mode: 'nodes' }
      )
    }
  }
}
