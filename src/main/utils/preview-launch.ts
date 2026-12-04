import type http from 'node:http'
import { createPreviewBridge } from './preview-bridge'

type Handler = (...args: unknown[]) => unknown | Promise<unknown>

/** Start the local preview connection only when explicitly configured. */
export function startPreviewBridge(
  env: NodeJS.ProcessEnv,
  handlers: Record<string, Handler>,
  onError: (error: Error) => void
): http.Server | undefined {
  const pipe = env.CLASH_NEO_PREVIEW_PIPE
  const token = env.CLASH_NEO_PREVIEW_TOKEN
  if (!pipe && !token) return undefined
  if (
    process.platform !== 'win32' ||
    !pipe ||
    !/^\\\\\.\\pipe\\clash-neo-preview-[a-f0-9]{32}$/i.test(pipe) ||
    !token ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    onError(new Error('Invalid preview connection settings'))
    return undefined
  }
  const server = createPreviewBridge(token, handlers)
  server.on('error', onError)
  server.listen(pipe)
  return server
}
