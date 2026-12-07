import '@renderer/utils/tauri-bridge'

async function bootstrap(): Promise<void> {
  if (import.meta.env.DEV && typeof window !== 'undefined' && !window.electron) {
    await import('@renderer/utils/browser-shim')
  }
  const { mountApp } = await import('@renderer/app-entry')
  await mountApp()
}

void bootstrap()
