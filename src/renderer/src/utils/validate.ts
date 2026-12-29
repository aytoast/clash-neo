export interface ValidationResult {
  ok: boolean
  error?: string
}

const isIPv4Addr = (ip: string): boolean => {
  const parts = ip.split('.')
  if (parts.length !== 4) return false
  return parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
}

const isIPv6Addr = (ip: string): boolean => {
  if (!ip || ip.includes(':::')) return false
  const doubleColonParts = ip.split('::')
  if (doubleColonParts.length > 2) return false
  const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : []
  const right = doubleColonParts[1] ? doubleColonParts[1].split(':') : []
  const allGroups = [...left, ...right]
  if (doubleColonParts.length === 1 && allGroups.length !== 8) return false
  if (doubleColonParts.length === 2 && allGroups.length >= 8) return false
  return allGroups.every((g) => /^[0-9a-fA-F]{1,4}$/.test(g))
}

const isValidHostname = (host: string): boolean =>
  host.length > 0 &&
  host.length <= 253 &&
  /^[A-Za-z0-9.-]+$/.test(host) &&
  !host.startsWith('-') &&
  !host.endsWith('-') &&
  !host.includes('..')

const validationResult = (ok: boolean, error: string): ValidationResult =>
  ok ? { ok: true } : { ok: false, error }

export const isValid = (result: ValidationResult): boolean => result.ok
export const getError = (result: ValidationResult): string | undefined => result.error

export const ipCIDRValidator = (value: string): boolean => {
  const parts = value.split('/')
  if (parts.length !== 2) return false
  const [ip, prefixStr] = parts
  if (!/^(0|[1-9]\d{0,2})$/.test(prefixStr)) return false
  const prefix = Number(prefixStr)
  if (isIPv4Addr(ip)) return prefix >= 0 && prefix <= 32
  if (isIPv6Addr(ip)) return prefix >= 0 && prefix <= 128
  return false
}

const isIPv6 = (ip: string): ValidationResult =>
  validationResult(isIPv6Addr(ip), '不是有效的 IPv6 地址')

const isValidPort = (port: string): ValidationResult => {
  const ok = /^\d+$/.test(port) && Number(port) >= 1 && Number(port) <= 65535
  return validationResult(ok, '端口号必须在 1-65535 范围内')
}

export const isValidListenAddress = (input: string | undefined): ValidationResult => {
  const value = input?.trim()
  if (!value) return { ok: true }
  if (/^:\d+$/.test(value)) return isValidPort(value.slice(1))

  const separatorIndex = value.lastIndexOf(':')
  if (separatorIndex < 0) return { ok: false, error: '应包含端口号' }

  const host = value.slice(0, separatorIndex)
  const portResult = isValidPort(value.slice(separatorIndex + 1))
  if (!portResult.ok) return portResult

  if (host.startsWith('[') && host.endsWith(']')) {
    return isIPv6(host.slice(1, -1))
  }

  return validationResult(isIPv4Addr(host) || isValidHostname(host), '主机名包含非法字符')
}
