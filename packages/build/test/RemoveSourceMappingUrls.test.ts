import { expect, test } from '@jest/globals'
import { mkdir, mkdtemp, readFile, rm, writeFile, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const RemoveSourceMaps = await import('../src/parts/RemoveSourceMaps/RemoveSourceMaps.ts')

const exists = async (path: string) => {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

test('strips dangling sourceMappingURL comments and sibling maps recursively', async () => {
  const root = await mkdtemp(join(tmpdir(), 'remove-source-mapping-urls-'))
  try {
    const dist = join(root, 'about-view-worker', 'dist')
    await mkdir(join(dist, 'nested'), { recursive: true })
    const withMap = join(dist, 'aboutWorkerMain.js')
    const withoutMap = join(dist, 'nested', 'chunk.js')
    await writeFile(withMap, 'console.log(1)\n//# sourceMappingURL=aboutWorkerMain.js.map\n')
    await writeFile(withMap + '.map', '{}')
    await writeFile(withoutMap, 'export const a = 1\r\n//# sourceMappingURL=chunk.js.map\r\nexport const b = 2\r\n')

    await RemoveSourceMaps.removeSourceMappingUrls(join(root, 'about-view-worker'))

    expect(await readFile(withMap, 'utf8')).toBe('console.log(1)\n')
    expect(await exists(withMap + '.map')).toBe(false)
    expect(await readFile(withoutMap, 'utf8')).toBe('export const a = 1\r\nexport const b = 2\r\n')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('leaves files without source mapping comments and non-js files untouched', async () => {
  const root = await mkdtemp(join(tmpdir(), 'remove-source-mapping-urls-'))
  try {
    const plain = join(root, 'plain.js')
    const json = join(root, 'data.json')
    await writeFile(plain, 'export const a = 1\n')
    await writeFile(json, '{"comment": "//# sourceMappingURL=x.js.map"}')

    await RemoveSourceMaps.removeSourceMappingUrls(root)

    expect(await readFile(plain, 'utf8')).toBe('export const a = 1\n')
    expect(await readFile(json, 'utf8')).toBe('{"comment": "//# sourceMappingURL=x.js.map"}')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('does nothing when the directory does not exist', async () => {
  const root = await mkdtemp(join(tmpdir(), 'remove-source-mapping-urls-'))
  try {
    await expect(RemoveSourceMaps.removeSourceMappingUrls(join(root, 'missing'))).resolves.toBeUndefined()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
