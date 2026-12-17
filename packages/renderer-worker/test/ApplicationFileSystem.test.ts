import { expect, jest, test } from '@jest/globals'
// @ts-ignore Node APIs are available in Jest but excluded from the web worker types.
import { createHash } from 'node:crypto'

// The worker owns storage; renderer tests exercise routing and hashing through RPC.
const memory = new Map<string, string>()
const invokeFileSystem = jest.fn(async (command: string, id: string, method?: string, uri?: string, content?: string) => {
  const key = `${id}:${uri}`
  if (command === 'ApplicationFileSystem.dispose') {
    for (const key of memory.keys()) if (key.startsWith(`${id}:`)) memory.delete(key)
    return
  }
  switch (method) {
    case 'exists':
      return memory.has(key)
    case 'mkdir':
      return
    case 'readFile': {
      if (!memory.has(key)) throw new Error('missing file')
      return memory.get(key)
    }
    case 'stat': {
      const content = memory.get(key)
      return content === undefined ? { exists: false, size: 0 } : { exists: true, size: new Blob([content]).size }
    }
    case 'remove':
      memory.delete(key)
      return
    case 'writeFile':
      memory.set(key, content!)
      return
    default:
      throw new Error(`Unexpected filesystem operation ${method}`)
  }
})
jest.unstable_mockModule('../src/parts/FileSystemWorker/FileSystemWorker.js', () => ({ invoke: invokeFileSystem }))

jest.unstable_mockModule('../src/parts/FileSystem/FileSystem.js', () => ({
  readFile: jest.fn(async () => 'http content'),
}))

jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => ({
  invoke: jest.fn(async () => ({ found: true, result: 'provider content' })),
}))
const FileSystem = await import('../src/parts/ApplicationFileSystem/ApplicationFileSystem.ts')
const SharedFileSystem = await import('../src/parts/FileSystem/FileSystem.js')
const Extensions = await import('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js')

test('identical memory URIs belong to separate applications and disposal preserves siblings', async () => {
  await FileSystem.execute('source', 'writeFile', 'memfs:///main.ts', 'source')
  await FileSystem.execute('preview', 'writeFile', 'memfs:///main.ts', 'preview')
  expect(await FileSystem.execute('source', 'readFile', 'memfs:///main.ts')).toBe('source')
  expect(await FileSystem.execute('preview', 'readFile', 'memfs:///main.ts')).toBe('preview')
  expect(await FileSystem.execute('source', 'getFileSize', 'memfs:///main.ts')).toBe(6)
  expect(await FileSystem.execute('preview', 'getFileSize', 'memfs:///main.ts')).toBe(7)
  await FileSystem.dispose('preview')
  expect(await FileSystem.execute('source', 'readFile', 'memfs:///main.ts')).toBe('source')
  expect(await FileSystem.execute('preview', 'exists', 'memfs:///main.ts')).toBe(false)
  await FileSystem.dispose('source')
})

test('custom schemes use only the owning application runtime', async () => {
  expect(await FileSystem.execute('preview', 'readFile', 'sample:///README.md')).toBe('provider content')
  expect(Extensions.invoke).toHaveBeenCalledWith(
    'Extensions.invokeForApplication',
    'preview',
    'Extensions.executeFileSystemProviderReadFile',
    'sample',
    'sample:///README.md',
  )
  jest.mocked(Extensions.invoke).mockResolvedValueOnce({ found: false })
  await expect(FileSystem.execute('source', 'readFile', 'sample:///README.md')).rejects.toThrow('No sample filesystem provider in application source')
})

test('statWithMetadata routes to the owning application filesystem provider', async () => {
  const stat = { mtime: 123, size: 42, type: 7 }
  jest.mocked(Extensions.invoke).mockResolvedValueOnce({ found: true, result: stat })

  await expect(FileSystem.execute('preview', 'statWithMetadata', 'remote-ssh:///workspace/file.txt')).resolves.toEqual(stat)
  expect(Extensions.invoke).toHaveBeenCalledWith(
    'Extensions.invokeForApplication',
    'preview',
    'Extensions.executeFileSystemProviderStat',
    'remote-ssh',
    'remote-ssh:///workspace/file.txt',
  )
})

test('getFileSize reports provider content byte size for strings and blobs', async () => {
  for (const content of ['', 'héllo 🌍', new Blob(['🌍']), new Blob([new Uint8Array([0, 255, 128])])]) {
    jest.mocked(Extensions.invoke).mockResolvedValueOnce({ found: true, result: content })
    const expectedSize = content instanceof Blob ? content.size : new Blob([content]).size
    await expect(FileSystem.execute('preview', 'getFileSize', 'sample:///README.md')).resolves.toBe(expectedSize)
  }
  expect(Extensions.invoke).toHaveBeenLastCalledWith(
    'Extensions.invokeForApplication',
    'preview',
    'Extensions.executeFileSystemProviderReadFile',
    'sample',
    'sample:///README.md',
  )
})

test('getFileSize preserves provider failures and application ownership', async () => {
  jest.mocked(Extensions.invoke).mockResolvedValueOnce({ found: false })
  await expect(FileSystem.execute('source', 'getFileSize', 'sample:///README.md')).rejects.toThrow(
    'No sample filesystem provider in application source',
  )
  jest.mocked(Extensions.invoke).mockRejectedValueOnce(new Error('provider failed'))
  await expect(FileSystem.execute('preview', 'getFileSize', 'sample:///README.md')).rejects.toThrow('provider failed')
  expect(Extensions.invoke).toHaveBeenLastCalledWith(
    'Extensions.invokeForApplication',
    'preview',
    'Extensions.executeFileSystemProviderReadFile',
    'sample',
    'sample:///README.md',
  )
})

const hash = (content: string): string => createHash('sha256').update(content).digest('hex')

test('batch hashes preserve URI order, content changes, missing files, and application isolation', async () => {
  const uris = ['memfs:///main.ts', 'memfs:///missing.ts', 'memfs:///empty.ts', 'memfs:///folder']
  try {
    await FileSystem.execute('source', 'writeFile', uris[0], 'héllo 🌍')
    await FileSystem.execute('preview', 'writeFile', uris[0], 'preview')
    await FileSystem.execute('source', 'writeFile', uris[2], '')
    await FileSystem.execute('source', 'mkdir', uris[3])
    expect(await FileSystem.execute('source', 'getFileHashes', uris)).toEqual([hash('héllo 🌍'), null, hash(''), null])
    expect(await FileSystem.execute('preview', 'getFileHashes', uris)).toEqual([hash('preview'), null, null, null])
    await FileSystem.execute('source', 'writeFile', uris[0], 'changed')
    expect(await FileSystem.execute('source', 'getFileHashes', [uris[0], uris[0]])).toEqual([hash('changed'), hash('changed')])
    await FileSystem.execute('source', 'remove', uris[0])
    expect(await FileSystem.execute('source', 'getFileHashes', [uris[0]])).toEqual([null])
    expect(await FileSystem.execute('source', 'getFileHashes', [])).toEqual([])
  } finally {
    await FileSystem.dispose('source')
    await FileSystem.dispose('preview')
  }
})

test('batch hashes read extension providers in the owning application', async () => {
  jest.mocked(Extensions.invoke).mockResolvedValueOnce({ found: false })
  expect(await FileSystem.execute('preview', 'getFileHashes', ['missing:///file.ts', 'sample:///main.ts'])).toEqual([null, hash('provider content')])
  expect(Extensions.invoke).toHaveBeenLastCalledWith(
    'Extensions.invokeForApplication',
    'preview',
    'Extensions.executeFileSystemProviderReadFile',
    'sample',
    'sample:///main.ts',
  )
})

test('batch hashes reject invalid arguments before reading files', async () => {
  await expect(FileSystem.execute('source', 'getFileHashes', 'memfs:///main.ts')).rejects.toThrow('uris must be an array')
  await expect(FileSystem.execute('source', 'getFileHashes', ['memfs:///main.ts', 1])).rejects.toThrow('Application filesystem requires a URI')
})

test('batch hashes support HTTP assets alongside application memory files', async () => {
  await FileSystem.execute('source', 'writeFile', 'memfs:///main.ts', 'memory content')
  try {
    expect(await FileSystem.execute('source', 'getFileHashes', ['https://example.com/eslint.js', 'memfs:///main.ts'])).toEqual([
      hash('http content'),
      hash('memory content'),
    ])
    expect(SharedFileSystem.readFile).toHaveBeenLastCalledWith('https://example.com/eslint.js')
  } finally {
    await FileSystem.dispose('source')
  }
})

test('large batches bound concurrent reads and retain the order when reads finish out of order', async () => {
  const uris = Array.from({ length: 65 }, (_, index) => `https://example.com/${index}.js`)
  const pending = uris.map(() => Promise.withResolvers<string>())
  const started = Promise.withResolvers<void>()
  let calls = 0
  jest.mocked(SharedFileSystem.readFile).mockImplementation(async (uri: string) => {
    calls++
    if (calls === 32) started.resolve()
    return pending[uris.indexOf(uri)].promise
  })
  try {
    const result = FileSystem.execute('source', 'getFileHashes', uris)
    await started.promise
    expect(calls).toBe(32)
    for (let index = pending.length - 1; index >= 0; index--) pending[index].resolve(String(index))
    expect(await result).toEqual(uris.map((_, index) => hash(String(index))))
    expect(calls).toBe(65)
  } finally {
    for (const deferred of pending) deferred.resolve('')
    jest.mocked(SharedFileSystem.readFile).mockImplementation(async () => 'http content')
  }
})

test('directory versions retain the application identity in provider routing', async () => {
  await expect(FileSystem.execute('preview', 'getDirectoryVersion', 'remote-ssh://host/workspace')).resolves.toBe('provider content')
  expect(Extensions.invoke).toHaveBeenLastCalledWith(
    'Extensions.invokeForApplication',
    'preview',
    'Extensions.executeFileSystemProviderGetDirectoryVersion',
    'remote-ssh',
    'remote-ssh://host/workspace',
  )
})
