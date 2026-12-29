import { open, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const filenames = {
  geosite: ['geosite.dat'],
  geoip: ['geoip.dat'],
  mmdb: ['country.mmdb', 'geoip.db', 'geoip.metadb'],
  asn: ['asn.mmdb']
}

export async function readGeoData(dir: string, kind: unknown): Promise<Uint8Array> {
  if (kind !== 'geosite' && kind !== 'geoip' && kind !== 'mmdb' && kind !== 'asn') {
    throw new Error('Unknown database')
  }
  // Mihomo selects the first matching filename in sorted directory order.
  const [name] = (await readdir(dir, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && filenames[kind].includes(entry.name.toLowerCase()))
    .map((entry) => entry.name)
    .sort()
  if (!name) throw new Error('Local ' + kind + ' database unavailable')
  const file = await open(join(dir, name), 'r')
  try {
    const { size } = await file.stat()
    const limit = kind === 'geosite' ? 32 : 64
    if (!size || size > limit * 1024 * 1024) throw new Error('Invalid ' + kind + ' database size')
    const bytes = new Uint8Array(size)
    let offset = 0
    while (offset < size) {
      const { bytesRead } = await file.read(bytes, offset, size - offset)
      if (!bytesRead) throw new Error('Truncated ' + kind + ' database')
      offset += bytesRead
    }
    return bytes
  } finally {
    await file.close()
  }
}
