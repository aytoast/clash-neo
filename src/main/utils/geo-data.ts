import { open, readdir } from 'node:fs/promises'
import { join } from 'node:path'

export async function readGeoSiteData(dir: string): Promise<Uint8Array> {
  // Match Mihomo's case-insensitive filename lookup in sorted directory order.
  const [name] = (await readdir(dir, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.toLowerCase() === 'geosite.dat')
    .map((entry) => entry.name)
    .sort()
  if (!name) throw new Error('Local GeoSite database unavailable')
  const file = await open(join(dir, name), 'r')
  try {
    const { size } = await file.stat()
    if (!size || size > 32 * 1024 * 1024) throw new Error('Invalid GeoSite database size')
    const bytes = new Uint8Array(size)
    let offset = 0
    while (offset < size) {
      const { bytesRead } = await file.read(bytes, offset, size - offset)
      if (!bytesRead) throw new Error('Truncated GeoSite database')
      offset += bytesRead
    }
    return bytes
  } finally {
    await file.close()
  }
}
