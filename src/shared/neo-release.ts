export const NEO_REPOSITORY = 'aytoast/clash-neo'
export const NEO_GITHUB_URL = 'https://github.com/' + NEO_REPOSITORY
export const NEO_WINDOWS_APP_ID = 'com.aytoast.clashneo'

export function neoReleaseTag(version: string): string {
  return version.includes('-d') ? 'dev' : 'v' + version
}

export function neoReleasePage(version: string): string {
  return NEO_GITHUB_URL + '/releases/tag/' + encodeURIComponent(neoReleaseTag(version))
}
