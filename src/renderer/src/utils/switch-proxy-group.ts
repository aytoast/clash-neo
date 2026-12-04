import { mihomoChangeProxy, mihomoUnfixedProxy } from '@renderer/utils/ipc'

/** Switch a selector and release the manual pin on its previously selected automatic group. */
export async function switchProxyGroup(
  groups: readonly IMihomoMixedGroup[],
  selector: IMihomoMixedGroup,
  nextGroup: string
): Promise<void> {
  const previous = groups.find((group) => group.name === selector.now)
  await mihomoChangeProxy(selector.name, nextGroup)
  if (
    previous &&
    previous.name !== nextGroup &&
    previous.fixed &&
    (previous.type === 'URLTest' || previous.type === 'Fallback')
  ) {
    await mihomoUnfixedProxy(previous.name)
  }
}
