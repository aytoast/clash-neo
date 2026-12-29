export const NEO_REPOSITORY = 'aytoast/clash-neo'
export const NEO_GITHUB_URL = 'https://github.com/' + NEO_REPOSITORY

export function neoReleasePage(version: string, android: boolean): string {
  return (
    NEO_GITHUB_URL + '/releases/tag/' + (android ? 'android-v' : 'v') + encodeURIComponent(version)
  )
}
