export function exceedsDownloadLimit(error: unknown): boolean {
  return error instanceof Error && /maxContentLength.*exceeded/i.test(error.message)
}

/** Match Axios's byte limit when a direct download falls back to Electron. */
export async function readSubscriptionResponse(
  response: Response,
  limit?: number
): Promise<string> {
  if (!limit || !response.body) return response.text()
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return Buffer.concat(chunks, size).toString('utf8')
      size += value.byteLength
      if (size > limit) {
        await reader.cancel().catch(() => {})
        throw new Error(`maxContentLength size of ${limit} exceeded`)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
}
