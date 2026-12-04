type AppliedProfile = Record<string, unknown>

let applied: AppliedProfile | undefined
let generation = 0
let writeVersion = 0

export function getAppliedProfile(): AppliedProfile | undefined {
  return applied && structuredClone(applied)
}

export function clearAppliedProfile(): void {
  generation++
  applied = undefined
}

export function profileWritten(): number {
  return ++writeVersion
}

export function currentAppliedGeneration(): number {
  return generation
}

export function recordAppliedProfile(
  profile: AppliedProfile,
  expectedWrite: number,
  expectedGeneration: number
): void {
  if (expectedGeneration !== generation) return
  applied = expectedWrite === writeVersion ? structuredClone(profile) : undefined
}

export async function confirmAppliedProfile(
  profile: AppliedProfile,
  apply: () => Promise<unknown>,
  expectedWrite?: number
): Promise<void> {
  const candidate = structuredClone(profile)
  const version = generation
  await apply()
  if (version !== generation) return
  applied = expectedWrite === undefined || expectedWrite === writeVersion ? candidate : undefined
}
