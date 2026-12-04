export const PROXY_EXPORT_FORMATS = [
  'ClashMeta',
  'Stash',
  'Egern',
  'Surfboard',
  'Surge',
  'SurgeMac',
  'Loon',
  'ShadowRocket',
  'QX',
  'sing-box',
  'V2Ray',
  'URI',
  'JSON'
] as const

export type ProxyExportFormat = (typeof PROXY_EXPORT_FORMATS)[number]
