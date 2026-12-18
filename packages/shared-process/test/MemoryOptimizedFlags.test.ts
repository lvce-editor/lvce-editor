import { expect, test } from '@jest/globals'
import * as MemoryOptimizedFlags from '../src/parts/MemoryOptimizedFlags/MemoryOptimizedFlags.ts'

test('getJsFlags adds the memory optimized flags', () => {
  expect(MemoryOptimizedFlags.getJsFlags('')).toBe('--optimize-for-size --gc-memory-reducer-start-delay-ms=1000')
})

test('getJsFlags keeps existing flags and their values', () => {
  expect(MemoryOptimizedFlags.getJsFlags(' --expose-gc  --gc-memory-reducer-start-delay-ms=5000 ')).toBe(
    '--expose-gc --gc-memory-reducer-start-delay-ms=5000 --optimize-for-size',
  )
})

test('apply sets the flags for the main process and renderer processes and disables the gpu', () => {
  const switches: any[] = []
  const flags: string[] = []
  MemoryOptimizedFlags.apply({
    commandLine: {
      appendSwitch(name: string, value?: string): void {
        switches.push([name, value])
      },
      getSwitchValue(name: string): string {
        return name === 'js-flags' ? '--expose-gc' : ''
      },
    },
    setFlagsFromString(value: string): void {
      flags.push(value)
    },
  })
  const expected = '--expose-gc --optimize-for-size --gc-memory-reducer-start-delay-ms=1000'
  expect(flags).toEqual([expected])
  expect(switches).toEqual([
    ['js-flags', expected],
    ['disable-gpu', undefined],
  ])
})
