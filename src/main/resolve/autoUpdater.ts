import { copyFile, readFile, rm, writeFile } from 'fs/promises'
import path from 'path'
import os from 'os'
import { exec, spawn } from 'child_process'
import { promisify } from 'util'
import { createHash } from 'crypto'
import { app, shell } from 'electron'
import { mainWindow } from '../window'
import { appLogger } from '../utils/logger'
import { dataDir, exeDir, exePath, isPortable, resourcesFilesDir } from '../utils/dirs'
import { getControledMihomoConfig } from '../config'
import { DEFAULT_MIHOMO_PORTS } from '../../shared/appConfig'
import { NEO_REPOSITORY, neoReleasePage, neoReleaseTag } from '../../shared/neo-release'
import { checkAdminPrivileges } from '../core/manager'
import * as chromeRequest from '../utils/chromeRequest'
import { neoReleaseApi, resolveNeoUpdate, type GitHubRelease, type NeoUpdate } from './neoRelease'

declare const __NEO_BUILD_TIMESTAMP__: number

let updateInstallPromise: Promise<void> | undefined

type UpdaterProxy = chromeRequest.RequestOptions['proxy']

async function updaterProxy(): Promise<UpdaterProxy> {
  const { 'mixed-port': port = DEFAULT_MIHOMO_PORTS.mixed } = await getControledMihomoConfig()
  return port ? { protocol: 'http', host: '127.0.0.1', port } : false
}

async function readRelease(
  current: string,
  proxy: UpdaterProxy
): Promise<chromeRequest.Response<GitHubRelease>> {
  const allowIndex =
    process.platform === 'win32' &&
    process.arch === 'x64' &&
    isPortable() &&
    neoReleaseTag(current) !== 'dev'
  try {
    const response = await chromeRequest.get<GitHubRelease>(neoReleaseApi(current), {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Cache-Control': 'no-cache'
      },
      proxy,
      timeout: 15000,
      responseType: 'json'
    })
    if (
      !allowIndex ||
      (response.status !== 403 && response.status !== 429 && response.status < 500)
    )
      return response
  } catch (error) {
    if (!allowIndex) throw error
  }
  // Shared proxy exits can exhaust GitHub's anonymous quota. Apply the same
  // release, URL and digest validation to the repository's published index.
  return chromeRequest.get<GitHubRelease>(
    'https://raw.githubusercontent.com/' + NEO_REPOSITORY + '/stable-updates/updates/windows.json',
    {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      proxy,
      timeout: 15000,
      responseType: 'json'
    }
  )
}

async function latestUpdate(proxy: UpdaterProxy): Promise<NeoUpdate | undefined> {
  const current = app.getVersion()
  const response = await readRelease(current, proxy)
  // No stable release is a normal state for a repository with only dev builds.
  if (response.status === 404) return
  if (response.status !== 200)
    throw new Error('GitHub release lookup failed (HTTP ' + response.status + ')')
  return resolveNeoUpdate(
    response.data,
    current,
    {
      platform: process.platform,
      arch: process.arch,
      portable: isPortable(),
      legacy:
        process.platform === 'win32'
          ? parseInt(os.release(), 10) < 10
          : process.platform === 'darwin' && parseInt(os.release(), 10) < 20
    },
    __NEO_BUILD_TIMESTAMP__
  )
}

export async function checkUpdate(): Promise<IAppVersion | undefined> {
  const latest = await latestUpdate(await updaterProxy())
  return latest ? { version: latest.version, changelog: latest.changelog } : undefined
}

export function downloadAndInstallUpdate(version: string): Promise<void> {
  if (updateInstallPromise) return updateInstallPromise

  updateInstallPromise = installUpdate(version).catch((error) => {
    updateInstallPromise = undefined
    throw error
  })
  return updateInstallPromise
}

function verified(bytes: Buffer, update: NeoUpdate): boolean {
  return createHash('sha256').update(bytes).digest('hex') === update.sha256
}

async function ensureVerifiedPackage(update: NeoUpdate, proxy: UpdaterProxy): Promise<void> {
  const dest = path.join(dataDir(), update.file)
  const cached = await readFile(dest).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
    return undefined
  })
  if (cached) {
    if (verified(cached, update)) return
    await rm(dest, { force: true })
  }

  // Application updates use the pinned GitHub URL through the local proxy.
  let lastPercent = 0
  const res = await chromeRequest.get<ArrayBuffer>(update.url, {
    responseType: 'arraybuffer',
    timeout: 15 * 60 * 1000,
    proxy,
    headers: { Accept: 'application/octet-stream' },
    onProgress: (loaded, total) => {
      const percent = Math.round((loaded / total) * 100)
      if (percent <= lastPercent) return
      lastPercent = percent
      mainWindow?.webContents.send('updateDownloadProgress', { status: 'downloading', percent })
    }
  })
  if (res.status !== 200) throw new Error('Clash Neo download failed (HTTP ' + res.status + ')')
  mainWindow?.webContents.send('updateDownloadProgress', { status: 'verifying' })
  const bytes = Buffer.from(res.data)
  if (!verified(bytes, update)) throw new Error('Clash Neo package SHA-256 mismatch')
  await writeFile(dest, bytes, { flag: 'wx' })
}

async function installUpdate(version: string): Promise<void> {
  const proxy = await updaterProxy()
  // Never construct an installer path from untrusted IPC input or a stale dev tag.
  const update = await latestUpdate(proxy)
  if (!update || update.version !== version)
    throw new Error('Clash Neo release changed or is unavailable. Check for updates again.')
  if (process.platform === 'linux') {
    await shell.openExternal(neoReleasePage(update.version))
    updateInstallPromise = undefined
    return
  }
  const { file } = update
  try {
    await ensureVerifiedPackage(update, proxy)
    if (file.endsWith('.exe')) {
      try {
        const installerPath = path.join(dataDir(), file)
        const installerArgs = ['/S', '--updated', '--force-run']
        const isAdmin = await checkAdminPrivileges()

        if (isAdmin) {
          await appLogger.info('Running installer with existing admin privileges')
          spawn(installerPath, installerArgs, {
            detached: true,
            stdio: 'ignore'
          }).unref()
        } else {
          // 提升权限安装
          const escapedPath = installerPath.replace(/'/g, "''")
          const argsString = installerArgs.map((arg) => arg.replace(/'/g, "''")).join("', '")

          const command = `powershell  -NoProfile -Command "Start-Process -FilePath '${escapedPath}' -ArgumentList '${argsString}' -Verb RunAs -WindowStyle Hidden"`

          await appLogger.info('Starting installer with elevated privileges')

          const execPromise = promisify(exec)
          await execPromise(command, { windowsHide: true })

          await appLogger.info('Installer started successfully with elevation')
        }
        app.quit()
      } catch (installerError) {
        await appLogger.error('Failed to start installer, trying fallback', installerError)

        // Fallback: 尝试使用 shell.openPath 打开安装包
        try {
          await shell.openPath(path.join(dataDir(), file))
          await appLogger.info('Opened installer with shell.openPath as fallback')
        } catch (fallbackError) {
          await appLogger.error('Fallback method also failed', fallbackError)
          const installerErrorMessage =
            installerError instanceof Error ? installerError.message : String(installerError)
          const fallbackErrorMessage =
            fallbackError instanceof Error ? fallbackError.message : String(fallbackError)
          throw new Error(
            `Failed to execute installer: ${installerErrorMessage}. Fallback also failed: ${fallbackErrorMessage}`
          )
        }
      }
    }
    if (file.endsWith('.7z')) {
      await copyFile(path.join(resourcesFilesDir(), '7za.exe'), path.join(dataDir(), '7za.exe'))
      spawn(
        'cmd',
        [
          '/C',
          `"timeout /t 2 /nobreak >nul && "${path.join(dataDir(), '7za.exe')}" x -o"${exeDir()}" -y "${path.join(dataDir(), file)}" & start "" "${exePath()}""`
        ],
        {
          shell: true,
          detached: true
        }
      ).unref()
      app.quit()
    }
    if (file.endsWith('.pkg')) {
      try {
        const execPromise = promisify(exec)
        const shell = `installer -pkg ${path.join(dataDir(), file).replace(' ', '\\\\ ')} -target /`
        const command = `do shell script "${shell}" with administrator privileges`
        await execPromise(`osascript -e '${command}'`)
        app.relaunch()
        app.quit()
      } catch {
        shell.openPath(path.join(dataDir(), file))
      }
    }
  } catch (e) {
    await appLogger.error('Failed to download or install update', e)
    await rm(path.join(dataDir(), file), { force: true }).catch((removeError) =>
      appLogger.warn('Failed to remove failed update file', removeError)
    )
    throw e
  }
}
