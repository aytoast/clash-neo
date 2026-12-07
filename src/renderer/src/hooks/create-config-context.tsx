import React, { createContext, useContext, ReactNode, useEffect } from 'react'
import useSWR, { KeyedMutator } from 'swr'

interface ConfigContextValue<T> {
  config: T | undefined
  mutate: KeyedMutator<T>
}

interface CreateConfigContextOptions<T> {
  swrKey: string
  fetcher: () => Promise<T>
  ipcEvent: string
}

export function createConfigContext<T>(options: CreateConfigContextOptions<T>) {
  const { swrKey, fetcher, ipcEvent } = options
  const Context = createContext<ConfigContextValue<T> | undefined>(undefined)

  const Provider: React.FC<{ children: ReactNode }> = ({ children }) => {
    // 用箭头函数包一层，避免 SWR 把 key 字符串当作参数传给 fetcher（会让 force 参数恒为真）
    const { data: config, mutate } = useSWR(swrKey, () => fetcher(), {
      revalidateOnFocus: true,
      focusThrottleInterval: 5000,
      refreshInterval: 30000
    })

    useEffect(() => {
      const handler = (): void => {
        mutate()
      }
      const unsubConfig = window.electron.ipcRenderer.on(ipcEvent, handler)
      const unsubFocused = window.electron.ipcRenderer.on('windowFocused', handler)
      return () => {
        unsubConfig()
        unsubFocused()
      }
    }, [mutate])

    return <Context.Provider value={{ config, mutate }}>{children}</Context.Provider>
  }

  const useConfig = (): ConfigContextValue<T> => {
    const context = useContext(Context)
    if (!context) {
      throw new Error(`useConfig must be used within Provider`)
    }
    return context
  }

  return { Provider, useConfig, Context }
}
