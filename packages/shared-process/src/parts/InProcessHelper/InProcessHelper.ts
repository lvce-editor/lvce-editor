import { pathToFileURL } from 'node:url'

// Experimental memory optimized build (`--memory-optimized`): the file system
// process and the file watcher process run inside the main process, without
// a utility process or worker thread of their own.
//
// These helpers read `process.parentPort` and `process.argv` only
// synchronously while their module is evaluated. The globals are replaced by
// a module which is evaluated right before the helper and restored by a module
// which is evaluated right after it, in the same synchronous evaluation of one
// module graph, so other code of the main process never sees them.

const inProcessPathRegexes: readonly RegExp[] = [
  /[\\/]node_modules[\\/]@lvce-editor[\\/]file-system-process[\\/]dist[\\/]index\.js$/,
  /[\\/]node_modules[\\/]@lvce-editor[\\/]file-watcher-process[\\/]dist[\\/]index\.js$/,
]

/**
 * All helpers in the main process see the same `process.env`, so only helpers
 * forked with the environment of the main process and without `execArgv`
 * (e.g. for debugging) run in process.
 */
export const isInProcessPath = (path: string, options?: any): boolean => {
  if (options && Array.isArray(options.execArgv) && options.execArgv.length > 0) {
    return false
  }
  if (options?.env && options.env !== process.env) {
    return false
  }
  return inProcessPathRegexes.some((regex) => regex.test(path))
}

export const stateKey = 'lvce.memoryOptimized.inProcessHelper'

interface Globals {
  readonly argv: string[]
  readonly hasParentPort: boolean
  readonly parentPort: unknown
}

interface PendingLoad {
  readonly argv: readonly string[]
  readonly parentPort: unknown
  saved: Globals | undefined
}

interface State {
  readonly enter: (id: number) => void
  readonly leave: (id: number) => void
  readonly loads: Map<number, PendingLoad>
}

const proc: any = process

const createState = (): State => {
  const loads = new Map<number, PendingLoad>()
  const enter = (id: number): void => {
    const load = loads.get(id)
    if (!load || load.saved) {
      return
    }
    load.saved = {
      argv: proc.argv,
      hasParentPort: Object.hasOwn(proc, 'parentPort'),
      parentPort: proc.parentPort,
    }
    proc.argv = [...load.argv]
    proc.parentPort = load.parentPort
  }
  const leave = (id: number): void => {
    const load = loads.get(id)
    if (!load) {
      return
    }
    loads.delete(id)
    const { saved } = load
    if (!saved) {
      return
    }
    proc.argv = saved.argv
    if (saved.hasParentPort) {
      proc.parentPort = saved.parentPort
    } else {
      delete proc.parentPort
    }
  }
  return { enter, leave, loads }
}

const getState = (): State => {
  const key = Symbol.for(stateKey)
  const existing = Reflect.get(globalThis, key)
  if (existing) {
    return existing
  }
  const state = createState()
  Reflect.set(globalThis, key, state)
  return state
}

const toDataUrl = (code: string): string => {
  return `data:text/javascript,${encodeURIComponent(code)}`
}

const getCallCode = (method: 'enter' | 'leave', id: number): string => {
  return `globalThis[Symbol.for(${JSON.stringify(stateKey)})].${method}(${id})\n`
}

/**
 * The returned module imports, in this order: a module which sets the
 * globals, the helper and a module which restores the globals. A query string
 * gives a restarted helper a new module instance.
 */
export const getEntryUrl = (path: string, id: number): string => {
  const helperUrl = pathToFileURL(path)
  helperUrl.search = `lvceHelper=${id}`
  const imports = [toDataUrl(getCallCode('enter', id)), helperUrl.href, toDataUrl(getCallCode('leave', id))]
  return toDataUrl(imports.map((url) => `import ${JSON.stringify(url)}\n`).join(''))
}

let nextId = 0

let queue: Promise<void> = Promise.resolve()

const importModule = (url: string): Promise<unknown> => {
  return import(url)
}

/**
 * Evaluates the helper module in the main process. `process.argv` and
 * `process.parentPort` have the values of a utility process while the helper
 * module is evaluated. Helpers are loaded one after another.
 */
export const load = ({
  argv,
  load = importModule,
  parentPort,
  path,
}: {
  argv: readonly string[]
  parentPort: unknown
  path: string
  load?: (url: string) => Promise<unknown>
}): Promise<void> => {
  const state = getState()
  const id = ++nextId
  state.loads.set(id, { argv, parentPort, saved: undefined })
  const result = queue.then(async () => {
    try {
      await load(getEntryUrl(path, id))
    } finally {
      // Also restores the globals when the helper module fails to evaluate.
      state.leave(id)
    }
  })
  queue = result.catch(() => {})
  return result
}
