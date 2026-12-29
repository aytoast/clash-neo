import { expect, it, vi } from 'vitest'
import { exceedsDownloadLimit, readSubscriptionResponse } from './subscription-response'

it('counts bytes even when a UTF-8 character crosses chunk boundaries', async () => {
  const bytes = new TextEncoder().encode('中文')
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, 2))
      controller.enqueue(bytes.slice(2))
      controller.close()
    }
  })
  await expect(readSubscriptionResponse(new Response(body), 6)).resolves.toBe('中文')
})

it('cancels oversized bodies without relying on Content-Length', async () => {
  const cancel = vi.fn()
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(5))
    },
    cancel
  })
  const error = await readSubscriptionResponse(new Response(body), 4).catch((err) => err)
  expect(exceedsDownloadLimit(error)).toBe(true)
  expect(cancel).toHaveBeenCalledOnce()
  expect(exceedsDownloadLimit(new Error('connection reset'))).toBe(false)
})
