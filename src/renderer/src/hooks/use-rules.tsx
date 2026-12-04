import React, { createContext, useContext, ReactNode } from 'react'
import useSWR from 'swr'
import { mihomoRules } from '@renderer/utils/ipc'

interface RulesContextType {
  rules: IMihomoRulesInfo | undefined
  mutate: () => void
}

const RulesContext = createContext<RulesContextType | undefined>(undefined)

export const RulesProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { data: rules, mutate } = useSWR<IMihomoRulesInfo>('mihomoRules', mihomoRules, {
    errorRetryInterval: 200,
    errorRetryCount: 10,
    refreshInterval: 30000,
    focusThrottleInterval: 5000,
    revalidateOnFocus: true
  })

  React.useEffect(() => {
    const handler = (): void => {
      mutate()
    }
    const unsubRules = window.electron.ipcRenderer.on('rulesUpdated', handler)
    const unsubFocused = window.electron.ipcRenderer.on('windowFocused', handler)
    return () => {
      unsubRules()
      unsubFocused()
    }
  }, [mutate])

  return <RulesContext.Provider value={{ rules, mutate }}>{children}</RulesContext.Provider>
}

export const useRules = (): RulesContextType => {
  const context = useContext(RulesContext)
  if (context === undefined) {
    throw new Error('useRules must be used within an RulesProvider')
  }
  return context
}
