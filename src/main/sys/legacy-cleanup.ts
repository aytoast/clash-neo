import { existsSync } from 'fs'
import axios from 'axios'
import { triggerAutoProxy, triggerManualProxy } from 'sysproxy-rs'
import { isIsolatedPreview } from '../utils/dirs'
import { systemLogger } from '../utils/logger'

const HELPER_SOCKET_PATH = '/tmp/mihomo-party-helper.sock'

/** Clear any leftover OS proxy settings once when upgrading from versions that used System proxy. */
export async function clearLegacySystemProxy(): Promise<void> {
  if (isIsolatedPreview()) return

  if (process.platform === 'darwin') {
    if (!existsSync(HELPER_SOCKET_PATH)) return
    try {
      await axios.get('http://localhost/off', {
        socketPath: HELPER_SOCKET_PATH,
        timeout: 750
      })
    } catch {
      // ignore if helper is unavailable
    }
    return
  }

  try {
    triggerAutoProxy(false, '')
    triggerManualProxy(false, '', 0, '')
  } catch (error) {
    await systemLogger.warn('Failed to clear legacy system proxy setting', error)
  }
}
