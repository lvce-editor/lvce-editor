import { VError } from '@lvce-editor/verror'
import { existsSync } from 'fs'
import { readdir, readFile, rm } from 'fs/promises'
import * as IsEnoentError from '../IsEnoentError/IsEnoentError.ts'
import * as Path from '../Path/Path.ts'
import * as Remove from '../Remove/Remove.ts'
import * as Replace from '../Replace/Replace.ts'
import * as WriteFile from '../WriteFile/WriteFile.ts'

const SOURCE_MAPPING_URL_COMMENT = /^\/\/[#@] sourceMappingURL=[^\r\n]*(\r?\n)?/gm

export const removeSourceMaps = async (absolutePath) => {
  try {
    const dirents = await readdir(absolutePath, { recursive: true })
    for (const dirent of dirents) {
      const absoluteDirentPath = Path.join(absolutePath, dirent)
      if (dirent.endsWith('.js')) {
        const sourceMapPath = absoluteDirentPath + '.map'
        if (!existsSync(sourceMapPath)) {
          continue
        }
        await Remove.remove(sourceMapPath)
        const baseName = Path.baseName(sourceMapPath)
        await Replace.replace({
          path: absoluteDirentPath,
          occurrence: `//# sourceMappingURL=${baseName}`,
          replacement: '',
        })
      }
    }
  } catch (error) {
    if (IsEnoentError.isEnoentError(error)) {
      return
    }
    throw new VError(error, `failed to remove source maps`)
  }
}

/**
 * Makes a copied output tree ship without source map references.
 *
 * Unlike removeSourceMaps, this also strips `//# sourceMappingURL=` comments whose
 * .map file is absent, because DevTools still requests those URLs and the static
 * content security policy (connect-src not set) blocks each request.
 */
export const removeSourceMappingUrls = async (absolutePath) => {
  try {
    const dirents = await readdir(absolutePath, { recursive: true, withFileTypes: true })
    for (const dirent of dirents) {
      if (!dirent.isFile() || !dirent.name.endsWith('.js')) {
        continue
      }
      const absoluteDirentPath = Path.join(dirent.parentPath, dirent.name)
      const content = await readFile(absoluteDirentPath, 'utf8')
      if (!content.includes('sourceMappingURL=')) {
        continue
      }
      await rm(absoluteDirentPath + '.map', { force: true })
      const newContent = content.replace(SOURCE_MAPPING_URL_COMMENT, '')
      if (newContent !== content) {
        await WriteFile.writeFile({
          to: absoluteDirentPath,
          content: newContent,
        })
      }
    }
  } catch (error) {
    if (IsEnoentError.isEnoentError(error)) {
      return
    }
    throw new VError(error, `failed to remove source mapping urls`)
  }
}
