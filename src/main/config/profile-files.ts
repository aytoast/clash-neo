import { execFile } from 'child_process'
import { randomBytes } from 'crypto'
import { readFile, unlink } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { promisify } from 'util'
import { mihomoCorePath, mihomoProfileWorkDir, mihomoWorkDir } from '../utils/dirs'
import { atomicWriteFile } from '../utils/safeFile'
import { getAppConfig } from './app'
import { getProfileConfig } from './profile'

const execFilePromise = promisify(execFile)

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[a-zA-Z]:\\/.test(path)
}

export async function getFileStr(path: string): Promise<string> {
  const { diffWorkDir = false } = await getAppConfig()
  const { current } = await getProfileConfig()
  if (isAbsolutePath(path)) {
    return await readFile(path, 'utf-8')
  }
  return await readFile(
    join(diffWorkDir ? mihomoProfileWorkDir(current) : mihomoWorkDir(), path),
    'utf-8'
  )
}

export async function setFileStr(path: string, content: string): Promise<void> {
  const { diffWorkDir = false } = await getAppConfig()
  const { current } = await getProfileConfig()
  if (isAbsolutePath(path)) {
    await atomicWriteFile(path, content, { encoding: 'utf8' })
  } else {
    await atomicWriteFile(
      join(diffWorkDir ? mihomoProfileWorkDir(current) : mihomoWorkDir(), path),
      content,
      { encoding: 'utf8' }
    )
  }
}

const MRS_RULESET_BEHAVIORS = ['domain', 'ipcidr', 'classical'] as const

export async function convertMrsRuleset(filePath: string, behavior: string): Promise<string> {
  // behavior 来自订阅下发的 rule-providers，属于不可信输入，只接受内核支持的固定取值
  if (!(MRS_RULESET_BEHAVIORS as readonly string[]).includes(behavior)) {
    throw new Error(`Unsupported ruleset behavior: ${behavior}`)
  }

  const { core = 'mihomo' } = await getAppConfig()
  const corePath = mihomoCorePath(core)
  const { diffWorkDir = false } = await getAppConfig()
  const { current } = await getProfileConfig()
  const fullPath = isAbsolutePath(filePath)
    ? filePath
    : join(diffWorkDir ? mihomoProfileWorkDir(current) : mihomoWorkDir(), filePath)

  const tempFileName = `mrs-convert-${randomBytes(8).toString('hex')}.txt`
  const tempFilePath = join(tmpdir(), tempFileName)

  try {
    await execFilePromise(corePath, ['convert-ruleset', behavior, 'mrs', fullPath, tempFilePath])
    const content = await readFile(tempFilePath, 'utf-8')
    await unlink(tempFilePath)
    return content
  } catch (error) {
    try {
      await unlink(tempFilePath)
    } catch {
      // ignore
    }
    throw error
  }
}

// 插件订阅内容未通过核心校验：与磁盘写入失败区分开，调用方按"服务端给了坏配置"的瞬时失败处理，
// 保留旧订阅。用 code 而不是 class 身份识别，模块被 mock 时依然可判。
export const PLUGIN_PROFILE_INVALID = 'PLUGIN_PROFILE_INVALID'

export class PluginProfileInvalidError extends Error {
  code = PLUGIN_PROFILE_INVALID
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'PluginProfileInvalidError'
  }
}

export function isPluginProfileInvalidError(e: unknown): boolean {
  return (
    typeof e === 'object' && e !== null && (e as { code?: unknown }).code === PLUGIN_PROFILE_INVALID
  )
}
