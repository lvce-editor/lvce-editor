// Experimental memory optimized build (`--memory-optimized`): V8 enlarges the
// young generation of the main process heap while the application starts and
// keeps it while the application is idle afterwards (about 7 MiB unused). The
// size limit can only be set when the main process starts, so instead the main
// process runs one garbage collection which also shrinks the heap when the
// startup work is done, and again only when the heap has grown considerably.

/** Time after a window finished loading until the startup work is done. */
export const startupDelay = 5000

export const checkInterval = 60_000

/** Heap growth since the last collection which causes another collection. */
export const growthThreshold = 4 * 1024 * 1024

type GarbageCollector = (options: { type: 'major'; execution: 'sync'; flavor: 'last-resort' }) => void

export interface Dependencies {
  readonly app: { on: (event: 'browser-window-created', listener: (event: unknown, window: any) => void) => void }
  readonly clearTimeout?: (timeout: any) => void
  readonly getHeapStatistics: () => { total_heap_size: number }
  readonly runInNewContext: (code: string) => unknown
  readonly setFlagsFromString: (flags: string) => void
  readonly setInterval?: (callback: () => void, ms: number) => { unref?: () => void }
  readonly setTimeout?: (callback: () => void, ms: number) => unknown
}

/**
 * Returns V8's `gc` function without exposing it as a global of the main
 * process or of contexts which are created later, e.g. worker threads.
 */
export const getGarbageCollector = ({
  runInNewContext,
  setFlagsFromString,
}: Pick<Dependencies, 'runInNewContext' | 'setFlagsFromString'>): GarbageCollector => {
  const existing = Reflect.get(globalThis, 'gc')
  if (typeof existing === 'function') {
    return existing
  }
  setFlagsFromString('--expose-gc')
  try {
    const gc = runInNewContext('gc')
    if (typeof gc !== 'function') {
      throw new TypeError('Expected V8 to expose gc')
    }
    return gc as GarbageCollector
  } finally {
    setFlagsFromString('--no-expose-gc')
  }
}

export const install = ({
  app,
  clearTimeout = globalThis.clearTimeout,
  getHeapStatistics,
  runInNewContext,
  setFlagsFromString,
  setInterval = globalThis.setInterval,
  setTimeout = globalThis.setTimeout,
}: Dependencies): void => {
  const gc = getGarbageCollector({ runInNewContext, setFlagsFromString })
  let heapSizeAfterCollection = Infinity
  let timeout: unknown
  const collect = (): void => {
    timeout = undefined
    // A last resort collection runs full collections until no more memory is
    // freed, with heap shrinking. It takes some milliseconds for this heap.
    gc({ execution: 'sync', flavor: 'last-resort', type: 'major' })
    heapSizeAfterCollection = getHeapStatistics().total_heap_size
  }
  const collectLater = (): void => {
    if (timeout !== undefined) {
      clearTimeout(timeout)
    }
    timeout = setTimeout(collect, startupDelay)
  }
  app.on('browser-window-created', (_event, window) => {
    window.webContents.once('did-finish-load', collectLater)
  })
  const check = (): void => {
    if (timeout === undefined && getHeapStatistics().total_heap_size > heapSizeAfterCollection + growthThreshold) {
      collect()
    }
  }
  setInterval(check, checkInterval).unref?.()
}
