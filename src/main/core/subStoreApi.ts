import path from 'node:path'
import { app, dialog } from 'electron'
import * as chromeRequest from '../utils/chromeRequest'
import { subStorePort } from '../resolve/server'
import { getAppConfig } from '../config'
import { atomicWriteFile } from '../utils/safeFile'

async function subStoreBaseUrl(): Promise<string> {
  const { useCustomSubStore = false, customSubStoreUrl = '' } = await getAppConfig()
  return useCustomSubStore ? customSubStoreUrl : `http://127.0.0.1:${subStorePort}`
}

export async function subStoreSubs(): Promise<ISubStoreSub[]> {
  const baseUrl = await subStoreBaseUrl()
  const res = await chromeRequest.get<{ data: ISubStoreSub[] }>(`${baseUrl}/api/subs`, {
    responseType: 'json'
  })
  return res.data.data
}

export async function subStoreCollections(): Promise<ISubStoreSub[]> {
  const baseUrl = await subStoreBaseUrl()
  const res = await chromeRequest.get<{ data: ISubStoreSub[] }>(`${baseUrl}/api/collections`, {
    responseType: 'json'
  })
  return res.data.data
}

/** List existing file records without fetching their potentially sensitive contents. */
export async function subStoreFiles(): Promise<ISubStoreSub[]> {
  const baseUrl = await subStoreBaseUrl()
  const res = await chromeRequest.get<{ data: ISubStoreSub[] }>(`${baseUrl}/api/files`, {
    responseType: 'json'
  })
  if (res.status < 200 || res.status >= 300 || !res.data || !Array.isArray(res.data.data))
    throw new Error('Unable to load Sub-Store files')
  return res.data.data
}

/** Convert Clash YAML content into another client format using Sub-Store backend. */
export async function convertSubStoreContent(content: string, target: string): Promise<string> {
  const baseUrl = await subStoreBaseUrl()
  const tempName = `__clash_neo_export_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const createRes = await fetch(`${baseUrl}/api/subs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: tempName, source: 'local', content })
  })
  if (!createRes.ok) {
    throw new Error(`Sub-Store create failed (${createRes.status})`)
  }
  try {
    const dlRes = await fetch(
      `${baseUrl}/download/${encodeURIComponent(tempName)}?target=${encodeURIComponent(target)}`
    )
    if (!dlRes.ok) {
      throw new Error(`Sub-Store convert failed (${dlRes.status})`)
    }
    return await dlRes.text()
  } finally {
    await fetch(`${baseUrl}/api/sub/${encodeURIComponent(tempName)}`, { method: 'DELETE' }).catch(
      () => {}
    )
  }
}

/** Save the file produced by Sub-Store, including its existing processing steps. */
export async function exportSubStoreFile(name: string): Promise<{ path?: string }> {
  if (typeof name !== 'string' || !name.trim() || name.length > 1000 || /\p{Cc}/u.test(name))
    throw new Error('Invalid Sub-Store file name')
  const safeName = name
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/[. ]+$/, '')
    .slice(0, 120)
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Export file',
    defaultPath: path.join(app.getPath('documents'), safeName || 'sub-store-file')
  })
  if (canceled || !filePath) return {}
  const baseUrl = await subStoreBaseUrl()
  const res = await chromeRequest.get<Buffer>(`${baseUrl}/api/file/${encodeURIComponent(name)}`, {
    responseType: 'arraybuffer'
  })
  if (res.status < 200 || res.status >= 300 || !Buffer.isBuffer(res.data))
    throw new Error('Unable to export Sub-Store file')
  await atomicWriteFile(filePath, res.data, { mode: 0o600 })
  return { path: filePath }
}
