import { fileURLToPath, pathToFileURL } from 'node:url'
import * as ErrorCodes from '../ErrorCodes/ErrorCodes.ts'
import * as ExtensionManifest from '../ExtensionManifest/ExtensionManifest.ts'
import * as ExtensionManifestStatus from '../ExtensionManifestStatus/ExtensionManifestStatus.ts'
import * as FileSystem from '../FileSystem/FileSystem.ts'
import * as LinkedWorkerManifest from '../LinkedWorkerManifest/LinkedWorkerManifest.ts'
import * as Path from '../Path/Path.ts'
import * as Process from '../Process/Process.ts'

const getCliLinkArgs = (): any => {
  const links: any[] = []
  const argv = Process.argv.slice(2)
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--link') {
      const value = argv[i + 1]
      links.push({
        path: value || '',
        source: '--link',
      })
      i++
      continue
    }
    if (arg.startsWith('--link=')) {
      links.push({
        path: arg.slice('--link='.length),
        source: '--link',
      })
    }
  }
  return links
}

const resolveLinkPath = (path: any): any => {
  if (path.startsWith('file:')) {
    return fileURLToPath(path)
  }
  if (Path.isAbsolute(path)) {
    return path
  }
  return Path.join(Process.cwd(), path)
}

export const getLinkedExtensions = (): any => {
  return getCliLinkArgs().map((link: any) => {
    return {
      ...link,
      resolvedPath: resolveLinkPath(link.path),
    }
  })
}

export const getDevelopmentConfig = (): any => {
  const extensions = getLinkedExtensions().map((link: any) => ({
    path: link.resolvedPath,
    uri: pathToFileURL(link.resolvedPath).toString(),
  }))
  return {
    extensions,
    hotReload: Process.argv.includes('--hot-reload') && extensions.length > 0,
  }
}

const createMissingPathError = (link: any): any => {
  const error = new Error(`Failed to start: ${link.source} requires a folder path`)
  // @ts-ignore
  error.code = ErrorCodes.ENOENT
  return error
}

const createPathNotFoundError = (link: any): any => {
  const message = link.path === link.resolvedPath ? link.path : `${link.path} (resolved to ${link.resolvedPath})`
  const error = new Error(`Failed to start: ${link.source} path does not exist: ${message}`)
  // @ts-ignore
  error.code = ErrorCodes.ENOENT
  return error
}

const createExtensionNotFoundError = (link: any): any => {
  const message = link.path === link.resolvedPath ? link.path : `${link.path} (resolved to ${link.resolvedPath})`
  const error = new Error(`Failed to start: ${link.source} path does not contain an extension: ${message}`)
  // @ts-ignore
  error.code = ErrorCodes.E_MANIFEST_NOT_FOUND
  return error
}

export const validate = async (): Promise<any> => {
  const links = getLinkedExtensions()
  for (const link of links) {
    if (!link.path) {
      throw createMissingPathError(link)
    }
    if (!(await FileSystem.exists(link.resolvedPath))) {
      throw createPathNotFoundError(link)
    }
    const manifest = await ExtensionManifest.get(link.resolvedPath)
    if (
      manifest.status !== ExtensionManifestStatus.Resolved &&
      (await LinkedWorkerManifest.getLinkedWorkerPreferences(link.resolvedPath)).length === 0
    ) {
      throw createExtensionNotFoundError(link)
    }
  }
  return links
}
