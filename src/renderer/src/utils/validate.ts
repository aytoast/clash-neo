import validator from 'validator'

export interface ValidationResult {
  ok: boolean
  error?: string
}

const isValidHostname = (host: string): boolean =>
  validator.isFQDN(host, { require_tld: false }) ||
  validator.isAlphanumeric(host, 'en-US', { ignore: '-.' })

const validationResult = (ok: boolean, error: string): ValidationResult =>
  ok ? { ok: true } : { ok: false, error }

export const isValid = (result: ValidationResult): boolean => result.ok
export const getError = (result: ValidationResult): string | undefined => result.error
export const ipCIDRValidator = (value: string): boolean => validator.isIPRange(value)

const isIPv6 = (ip: string): ValidationResult =>
  validationResult(validator.isIP(ip, 6), '不是有效的 IPv6 地址')

const isValidPort = (port: string): ValidationResult =>
  validationResult(validator.isPort(port), '端口号必须在 1-65535 范围内')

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

  return validationResult(validator.isIP(host, 4) || isValidHostname(host), '主机名包含非法字符')
}
