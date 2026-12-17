import { expect, test } from '@jest/globals'
import { EventEmitter } from 'node:events'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import * as MainProcessMemoryReducer from '../src/parts/MainProcessMemoryReducer/MainProcessMemoryReducer.ts'

const createDependencies = (): any => {
  const app = new EventEmitter()
  const calls: any[] = []
  const timers: { callback: () => void; ms: number; cleared: boolean }[] = []
  const intervals: { callback: () => void; ms: number; unref: boolean }[] = []
  let heapSize = 10
  const dependencies = {
    app,
    clearTimeout: (timer: any): void => {
      timer.cleared = true
    },
    getHeapStatistics: (): { total_heap_size: number } => ({ total_heap_size: heapSize }),
    runInNewContext:
      (): unknown =>
      (options: unknown): number =>
        calls.push(options),
    setFlagsFromString: (flags: string): number => calls.push(flags),
    setInterval: (callback: () => void, ms: number): { unref: () => void } => {
      const interval = { callback, ms, unref: false }
      intervals.push(interval)
      return {
        unref(): void {
          interval.unref = true
        },
      }
    },
    setTimeout: (callback: () => void, ms: number): unknown => {
      const timer = { callback, cleared: false, ms }
      timers.push(timer)
      return timer
    },
  }
  const setHeapSize = (value: number): void => {
    heapSize = value
  }
  return { app, calls, dependencies, intervals, setHeapSize, timers }
}

const createWindow = (): any => {
  return { webContents: new EventEmitter() }
}

test('getGarbageCollector returns the gc function of V8 without exposing it as a global', () => {
  const hadGc = typeof Reflect.get(globalThis, 'gc') === 'function'
  const gc = MainProcessMemoryReducer.getGarbageCollector({ runInNewContext, setFlagsFromString })
  expect(typeof gc).toBe('function')
  gc({ execution: 'sync', flavor: 'last-resort', type: 'major' })
  expect(typeof Reflect.get(globalThis, 'gc') === 'function').toBe(hadGc)
  // Contexts which are created later don't get it either.
  expect(runInNewContext('typeof gc')).toBe('undefined')
})

test('getGarbageCollector reuses an exposed gc function, e.g. from --expose-gc', () => {
  const gc = (): void => {}
  Reflect.set(globalThis, 'gc', gc)
  try {
    const flags: string[] = []
    expect(MainProcessMemoryReducer.getGarbageCollector({ runInNewContext, setFlagsFromString: (value) => flags.push(value) })).toBe(gc)
    expect(flags).toEqual([])
  } finally {
    Reflect.deleteProperty(globalThis, 'gc')
  }
})

test('install collects garbage when the startup work of a window is done', () => {
  const { app, calls, dependencies, intervals, timers } = createDependencies()
  MainProcessMemoryReducer.install(dependencies)
  expect(calls).toEqual(['--expose-gc', '--no-expose-gc'])
  calls.length = 0
  const window = createWindow()
  app.emit('browser-window-created', {}, window)
  window.webContents.emit('did-finish-load')
  expect(timers.map((timer: any) => timer.ms)).toEqual([MainProcessMemoryReducer.startupDelay])
  expect(calls).toEqual([])
  timers[0].callback()
  expect(calls).toEqual([{ execution: 'sync', flavor: 'last-resort', type: 'major' }])
  // A later load of the same window doesn't collect again.
  window.webContents.emit('did-finish-load')
  expect(timers.length).toBe(1)
  expect(intervals.map((interval: any) => [interval.ms, interval.unref])).toEqual([[MainProcessMemoryReducer.checkInterval, true]])
})

test('install collects once when windows finish loading in quick succession', () => {
  const { app, calls, dependencies, timers } = createDependencies()
  MainProcessMemoryReducer.install(dependencies)
  calls.length = 0
  const first = createWindow()
  const second = createWindow()
  app.emit('browser-window-created', {}, first)
  app.emit('browser-window-created', {}, second)
  first.webContents.emit('did-finish-load')
  second.webContents.emit('did-finish-load')
  expect(timers.map((timer: any) => timer.cleared)).toEqual([true, false])
  timers[1].callback()
  expect(calls.length).toBe(1)
})

test('install collects again only when the heap has grown considerably', () => {
  const { app, calls, dependencies, intervals, setHeapSize, timers } = createDependencies()
  MainProcessMemoryReducer.install(dependencies)
  calls.length = 0
  const [interval] = intervals
  // Nothing to compare with before the first collection.
  interval.callback()
  expect(calls).toEqual([])
  const window = createWindow()
  app.emit('browser-window-created', {}, window)
  window.webContents.emit('did-finish-load')
  timers[0].callback()
  calls.length = 0
  setHeapSize(10 + MainProcessMemoryReducer.growthThreshold)
  interval.callback()
  expect(calls).toEqual([])
  setHeapSize(11 + MainProcessMemoryReducer.growthThreshold)
  interval.callback()
  expect(calls).toEqual([{ execution: 'sync', flavor: 'last-resort', type: 'major' }])
  // The size after this collection is the new reference.
  interval.callback()
  expect(calls.length).toBe(1)
})
