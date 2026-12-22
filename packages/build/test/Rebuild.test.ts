import { afterEach, expect, test } from '@jest/globals'
import { rebuild } from '../src/parts/Rebuild/Rebuild.ts'
import type { RebuildOptions } from '../src/parts/Rebuild/Rebuild.ts'

type RebuildFn = NonNullable<RebuildOptions['rebuildFn']>

const options = { electronVersion: '1.0.0', buildPath: '/tmp/native-build', arch: 'arm64' }

const originalArgv = [...process.argv]

afterEach(() => {
  process.argv.splice(0, process.argv.length, ...originalArgv)
})

test('rebuilds once when the first attempt succeeds', async () => {
  const calls: unknown[] = []
  const rebuildFn: RebuildFn = async (args) => {
    calls.push(args)
  }
  const logs: string[] = []

  await rebuild(options, { rebuildFn, retryDelayMs: 0, log: (message) => logs.push(message) })

  expect(calls).toEqual([{ buildPath: '/tmp/native-build', electronVersion: '1.0.0', arch: 'arm64', force: true }])
  expect(logs).toEqual([])
})

test('retries a failed rebuild and resolves once an attempt succeeds', async () => {
  let attempts = 0
  const rebuildFn: RebuildFn = async () => {
    attempts++
    if (attempts < 2) {
      throw new Error('ConnectTimeoutError')
    }
  }
  const logs: string[] = []

  await rebuild(options, { rebuildFn, retryDelayMs: 0, log: (message) => logs.push(message) })

  expect(attempts).toBe(2)
  expect(logs).toEqual(['Failed to rebuild native dependencies in /tmp/native-build (attempt 1/3), retrying...'])
})

test('throws a VError after the maximum number of attempts', async () => {
  let attempts = 0
  const rebuildFn: RebuildFn = async () => {
    attempts++
    throw new Error('node-gyp failed')
  }
  const logs: string[] = []

  await expect(rebuild(options, { rebuildFn, retryDelayMs: 0, log: (message) => logs.push(message) })).rejects.toThrow(
    'Failed to rebuild native dependencies in /tmp/native-build',
  )

  expect(attempts).toBe(3)
  expect(logs).toHaveLength(2)
})

test('uses the configured maximum number of attempts', async () => {
  let attempts = 0
  const rebuildFn: RebuildFn = async () => {
    attempts++
    throw new Error('node-gyp failed')
  }

  await expect(rebuild(options, { rebuildFn, maxAttempts: 5, retryDelayMs: 0, log: () => {} })).rejects.toThrow(
    'Failed to rebuild native dependencies',
  )

  expect(attempts).toBe(5)
})

test('only logs the final failure when --force is passed', async () => {
  process.argv.push('--force')
  let attempts = 0
  const rebuildFn: RebuildFn = async () => {
    attempts++
    throw new Error('node-gyp failed')
  }
  const errors: string[] = []
  const originalConsoleError = console.error
  console.error = (message: unknown) => {
    errors.push(String(message))
  }

  try {
    await rebuild(options, { rebuildFn, retryDelayMs: 0, log: () => {} })
  } finally {
    console.error = originalConsoleError
  }

  expect(attempts).toBe(3)
  expect(errors).toHaveLength(1)
  expect(errors[0]).toContain('Failed to rebuild native dependencies in /tmp/native-build')
  expect(errors[0]).toContain('node-gyp failed')
})
