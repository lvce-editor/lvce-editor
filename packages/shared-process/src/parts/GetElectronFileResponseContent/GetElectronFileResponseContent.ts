import { open, readFile } from 'node:fs/promises'
import type { ByteRange } from '../GetByteRange/GetByteRange.ts'
import * as AddCustomPathsToIndexHtml from '../AddCustomPathsToIndexHtml/AddCustomPathsToIndexHtml.ts'
import { getElectronLayout, getElectronLayoutHtml } from '../ElectronLayoutPage/ElectronLayoutPage.js'
import { applicationPagePreloadWorkers } from '../PageWorkerPreloads/PageWorkerPreloads.js'
import * as Platform from '../Platform/Platform.ts'
import * as ShouldTranspileTypescript from '../ShouldTranspileTypescript/ShouldTranspileTypescript.ts'
import * as TranspileTypeScript from '../TranspileTypeScript/TranspileTypeScript.ts'

const useCache = false // TODO enable this
const appRoutePattern = /(?:^|\/)(?:boards|board|chat|auth\/callback)\/?$/

const getWorkspaceUri = (url: string): string | undefined => {
  const baseUrl = `${Platform.scheme}://-/`
  if (!URL.canParse(url, baseUrl)) {
    return undefined
  }
  return new URL(url, baseUrl).searchParams.get('workspace') || undefined
}

const readRange = async (absolutePath: string, range: ByteRange): Promise<Buffer> => {
  const length = range.end - range.start + 1
  const buffer = Buffer.allocUnsafe(length)
  const file = await open(absolutePath, 'r')
  try {
    const { bytesRead } = await file.read(buffer, 0, length, range.start)
    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

export const getElectronFileResponseContent = async (request: any, absolutePath: any, url: any, range?: ByteRange): Promise<any> => {
  if (range) {
    return readRange(absolutePath, range)
  }
  if (ShouldTranspileTypescript.shouldTranspileTypescript(request, url)) {
    const content = await readFile(absolutePath)
    const newContent = await TranspileTypeScript.transpileTypeScript(content.toString(), useCache)
    if (typeof newContent === 'string') {
      return Buffer.from(newContent)
    }
    const newContentString = newContent.outputText
    const newContentBuffer = Buffer.from(newContentString)
    return newContentBuffer
  }
  let content = await readFile(absolutePath)
  const baseUrl = `${Platform.scheme}://-/`
  const indexUrl = typeof url === 'string' && URL.canParse(url, baseUrl) ? new URL(url, baseUrl) : undefined
  const isApplicationPage = indexUrl && appRoutePattern.test(indexUrl.pathname)
  const isElectronLayoutPage = indexUrl?.pathname === '/board.html' || indexUrl?.pathname === '/chat.html'
  const isAppIndex = indexUrl && (indexUrl.pathname === '/' || indexUrl.pathname === '/index.html' || isApplicationPage || isElectronLayoutPage)
  const runtimeConfig = {
    platform: request?.platform === 'remote' ? 'remote' : 'electron',
    workspaceUri: getWorkspaceUri(request?.url || url),
    ...(isApplicationPage && request?.platform === 'remote' ? { preloadWorkers: applicationPagePreloadWorkers } : {}),
  }
  if (isAppIndex) {
    let html = content.toString()
    if (!Platform.isProduction) {
      html = html.replace('    <link rel="manifest" href="/manifest.json" crossorigin="use-credentials" />\n', '')
      if (runtimeConfig.platform === 'electron') {
        // Packaged builds serve the prebuilt page for each layout instead.
        html = getElectronLayoutHtml(html, getElectronLayout(indexUrl.href))
      }
    }
    content = await AddCustomPathsToIndexHtml.addCustomPathsToIndexHtml(html, runtimeConfig)
  }
  if (typeof content === 'string') {
    content = Buffer.from(content)
  }
  return content
}
