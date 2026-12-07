const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']

export function calcTraffic(byte: number): string {
  let i = 0
  while (byte >= 1024 && i < UNITS.length - 1) {
    byte /= 1024
    i++
  }
  const str = byte.toFixed(2)
  const formatted =
    str.length <= 5 ? str : str.length === 6 ? byte.toFixed(1) : `${Math.round(byte)}`
  return `${formatted} ${UNITS[i]}`
}
