// A subscription can carry credentials in the path, query, or userinfo.
export function redactError(message: string): string {
  return message
    .replace(/https?:\/\/[^\s<>"']+/gi, '[URL]')
    .replace(/(\b(?:token|access_token|api_key|password)\s*=\s*)[^&\s]+/gi, '$1[redacted]')
}
