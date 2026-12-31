import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getElectronLayout, getElectronLayoutPage } from '../ElectronLayoutPage/ElectronLayoutPage.js'
import * as Path from '../Path/Path.ts'
import { removeQueryParameters } from '../RemoveQueryParameters/RemoveQueryParameters.ts'
import * as Root from '../Root/Root.ts'
import * as StaticPath from '../StaticPath/StaticPath.ts'

const invalidIconsPath = Path.join(Root.root, 'static', '__missing_vscode_icon__.svg')

export class InvalidRemotePathError extends Error {
  constructor(pathName: string) {
    super(`Invalid remote path: ${pathName}`)
    this.name = 'InvalidRemotePathError'
  }
}

export const isInvalidRemotePathError = (error: unknown): boolean => {
  return error instanceof InvalidRemotePathError
}

const getIconAbsolutePath = (pathName: any): any => {
  const relativePath = pathName.startsWith('/static/icons/') ? pathName.slice('/static/icons/'.length) : pathName.slice('/icons/'.length)
  if (!relativePath || relativePath.includes('/') || relativePath.includes('\\') || relativePath.includes('..')) {
    return invalidIconsPath
  }
  const codiconPath = Path.join(Root.root, 'packages', 'renderer-worker', 'node_modules', '@vscode', 'codicons', 'src', 'icons', relativePath)
  if (existsSync(codiconPath)) {
    return codiconPath
  }
  const staticIconPath = Path.join(Root.root, 'static', 'icons', relativePath)
  if (existsSync(staticIconPath)) {
    return staticIconPath
  }
  return invalidIconsPath
}

const driveLetterWithoutSlashPath = /^\/?[A-Za-z]:[^/]/
const driveLetterPath = /^\/?[A-Za-z]:\//
const appRoutePattern = /(?:^|\/)(?:boards|board|chat|auth\/callback)\/?$/

const getRemoteAbsolutePath = (pathName: string): string => {
  const uri = pathName.slice('/remote'.length)
  if (!uri) {
    throw new InvalidRemotePathError(pathName)
  }
  const normalized = uri.replaceAll('\\', '/')
  if (driveLetterWithoutSlashPath.test(normalized)) {
    throw new InvalidRemotePathError(pathName)
  }
  const normalizedUri = normalized.startsWith('/') ? normalized : `/${normalized}`
  if (driveLetterPath.test(normalized)) {
    return fileURLToPath(`file://` + normalizedUri)
  }
  return decodeURIComponent(normalized)
}

const getAppPageAbsolutePath = (pathName: string, useLayoutPages: boolean): string => {
  const staticPath = StaticPath.getStaticPath()
  const page = useLayoutPages ? getElectronLayoutPage(getElectronLayout(pathName)) : 'index.html'
  return Path.join(staticPath, page)
}

// TODO clean up this code
/**
 * @param useLayoutPages whether app routes resolve to the page generated for their layout, as in packaged Electron builds
 */
export const getElectronFileResponseAbsolutePath = (pathName: any, useLayoutPages = false): any => {
  const pathname = removeQueryParameters(pathName)
  if (appRoutePattern.test(pathname) || pathname === '/board.html' || pathname === '/chat.html') {
    return getAppPageAbsolutePath(pathName, useLayoutPages)
  }
  // TODO remove if/else in prod (use replacement)
  if (pathName === `/` || pathName.startsWith(`/?`)) {
    return getAppPageAbsolutePath(pathName, useLayoutPages)
  }
  if (pathName.startsWith(`/packages`)) {
    return Path.join(Root.root, pathName)
  }
  if (pathName.startsWith(`/static`)) {
    return Path.join(Root.root, pathName)
  }
  if (pathName.startsWith('/icons/') || pathName.startsWith('/static/icons/')) {
    return getIconAbsolutePath(pathName)
  }
  if (pathName.startsWith(`/extensions`)) {
    return Path.join(Root.root, pathName)
  }
  // TODO maybe have a separate protocol for remote, e.g. vscode has vscode-remote
  if (pathName.startsWith(`/remote`)) {
    return getRemoteAbsolutePath(pathName)
  }
  if (pathName.startsWith('/process-explorer/process-explorer-theme.css')) {
    const processExplorerThemeCss = join(tmpdir(), 'process-explorer-theme.css')
    return processExplorerThemeCss
  }
  // TODO move this to preview process
  if (pathName.startsWith('/home')) {
    return pathName
  }
  const staticPath = StaticPath.getStaticPath()
  return Path.join(staticPath, pathName)
}
