import { createHash } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { atomicWriteFile } from '../utils/safeFile'

type Entry = { hash: string; state: unknown }
type Journal = { version: 1; entries: Entry[] }
type Writer = typeof atomicWriteFile
const digest = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex')
const journalPath = (profile: string): string => `${profile}.clash-neo-state.json`

export async function removeStateRecord(profile: string): Promise<void> {
  await rm(journalPath(profile), { force: true })
}

async function readJournal(profile: string): Promise<Journal | undefined> {
  let contents: string
  try {
    contents = await readFile(journalPath(profile), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
  const value: unknown = JSON.parse(contents)
  if (
    !value ||
    typeof value !== 'object' ||
    (value as Journal).version !== 1 ||
    !Array.isArray((value as Journal).entries) ||
    !(value as Journal).entries.every(
      (entry) =>
        entry &&
        typeof entry.hash === 'string' &&
        /^[a-f0-9]{64}$/.test(entry.hash) &&
        entry.state &&
        typeof entry.state === 'object'
    )
  )
    throw new Error('Invalid source state journal')
  return value as Journal
}

export async function loadStateRecord(profile: string, content: string): Promise<unknown> {
  const journal = await readJournal(profile)
  return journal?.entries.find((entry) => entry.hash === digest(content))?.state
}

export async function journalHasLinkedSources(profile: string): Promise<boolean> {
  const journal = await readJournal(profile)
  return Boolean(
    journal?.entries.some(({ state }) => {
      if (!state || typeof state !== 'object') return false
      return ['draft', 'published'].some((key) => {
        const draft = (state as Record<string, unknown>)[key]
        return Boolean(
          draft &&
          typeof draft === 'object' &&
          Array.isArray((draft as { sources?: unknown }).sources) &&
          (draft as { sources: unknown[] }).sources.length
        )
      })
    })
  )
}

/** Write the journal first, retaining the state associated with the current profile. */
export async function writeStateRecord(
  profile: string,
  content: string,
  state: unknown,
  write: Writer = atomicWriteFile
): Promise<void> {
  const journal = await readJournal(profile)
  let prior: string | undefined
  try {
    prior = await readFile(profile, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const priorHash = prior === undefined ? undefined : digest(prior)
  const old = journal?.entries.find((entry) => entry.hash === priorHash)
  const next = { hash: digest(content), state }
  const entries = old && old.hash !== next.hash ? [next, old] : [next]
  await write(journalPath(profile), JSON.stringify({ version: 1, entries }), {
    encoding: 'utf8',
    mode: 0o600
  })
  if (prior !== content) await write(profile, content, { encoding: 'utf8', mode: 0o600 })
}
