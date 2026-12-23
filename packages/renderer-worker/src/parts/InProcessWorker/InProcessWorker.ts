// Electron builds and memory optimized builds (`--memory-optimized`):
// selected workers are bundled into the renderer worker file and run inside
// the renderer worker realm instead of in separate Workers. The build defines
// `globalThis.lvceInProcessWorkers` before the renderer worker code runs.
// Development, web and server builds do not define it, so every worker keeps its own thread.

export interface InProcessWorkerEntry {
  /** Production path suffix of the worker url, e.g. `/packages/panel-worker/dist/panelWorkerMain.js` */
  readonly path: string
  /** Renderer process preload id, when the renderer process would otherwise precreate the worker */
  readonly preloadId?: string
  /** Runs the bundled worker code with `scope` as its `globalThis` and `self` */
  readonly create: (scope: any, self: any) => unknown
}

export const registryKey = 'lvceInProcessWorkers'

const initializeId = 1

const getEntries = (): readonly InProcessWorkerEntry[] => {
  const entries = Reflect.get(globalThis, registryKey)
  return Array.isArray(entries) ? entries : []
}

const getPathname = (url: string): string => {
  const index = url.search(/[?#]/)
  return index === -1 ? url : url.slice(0, index)
}

export const getEntry = (url: string): InProcessWorkerEntry | undefined => {
  if (!url) {
    return undefined
  }
  const pathname = getPathname(url)
  return getEntries().find((entry) => pathname.endsWith(entry.path))
}

export const isPreloadDisabled = (preloadId: string): boolean => {
  return getEntries().some((entry) => entry.preloadId === preloadId)
}

// Messages between threads are delivered asynchronously as separate tasks.
// Workers depend on that, e.g. they attach listeners after posting `ready`.
const deliverLater = (fn: () => void): void => {
  setTimeout(fn, 0)
}

const isMessageEventType = (type: string): boolean => {
  return type === 'message' || type === 'messageerror'
}

const shouldBind = (value: unknown): value is Function => {
  // Host functions such as fetch or setTimeout throw an illegal invocation
  // error unless they are called with the actual global as receiver.
  // Constructors and namespaces keep their identity and static members.
  return typeof value === 'function' && !Object.hasOwn(value, 'prototype')
}

/**
 * Creates an object that behaves like a dedicated worker global scope for
 * code written for a module worker: messages posted to it go to `postToHost`,
 * message listeners receive messages from `dispatch`, global writes stay
 * private to this worker and everything else comes from the actual global.
 */
export const createScope = (name: string, postToHost: (message: unknown) => void): { scope: any; dispatch: (data: unknown) => void } => {
  const realGlobal: any = globalThis
  const messageTarget = new EventTarget()
  const overlay = new Map<PropertyKey, unknown>()
  const boundFunctions = new WeakMap<Function, Function>()
  let onmessage: any = null
  let closed = false
  const own: Record<PropertyKey, unknown> = {
    name,
    postMessage(message: unknown): void {
      if (closed) {
        return
      }
      deliverLater(() => postToHost(message))
    },
    addEventListener(type: string, listener: any, options?: any): void {
      if (isMessageEventType(type)) {
        messageTarget.addEventListener(type, listener, options)
        return
      }
      realGlobal.addEventListener(type, listener, options)
    },
    removeEventListener(type: string, listener: any, options?: any): void {
      if (isMessageEventType(type)) {
        messageTarget.removeEventListener(type, listener, options)
        return
      }
      realGlobal.removeEventListener(type, listener, options)
    },
    close(): void {
      closed = true
    },
  }
  const scope: any = new Proxy(realGlobal, {
    get(target, key): unknown {
      if (key === 'globalThis' || key === 'self') {
        return scope
      }
      if (key === 'onmessage') {
        return onmessage
      }
      if (Object.hasOwn(own, key)) {
        return own[key]
      }
      if (overlay.has(key)) {
        return overlay.get(key)
      }
      const value = Reflect.get(target, key)
      if (!shouldBind(value)) {
        return value
      }
      const existing = boundFunctions.get(value)
      if (existing) {
        return existing
      }
      const bound = value.bind(target)
      boundFunctions.set(value, bound)
      return bound
    },
    set(_target, key, value): boolean {
      if (key === 'onmessage') {
        if (onmessage) {
          messageTarget.removeEventListener('message', onmessage)
        }
        onmessage = value
        if (onmessage) {
          messageTarget.addEventListener('message', onmessage)
        }
        return true
      }
      overlay.set(key, value)
      return true
    },
    has(target, key): boolean {
      return key === 'onmessage' || Object.hasOwn(own, key) || overlay.has(key) || Reflect.has(target, key)
    },
    deleteProperty(_target, key): boolean {
      overlay.delete(key)
      return true
    },
  })
  const dispatch = (data: unknown): void => {
    deliverLater(() => {
      if (closed) {
        return
      }
      const event = new MessageEvent('message', { data })
      // Rpc clients which listen on the worker global reply via `event.target`.
      Object.defineProperty(event, 'target', { value: scope })
      Object.defineProperty(event, 'currentTarget', { value: scope })
      messageTarget.dispatchEvent(event)
    })
  }
  return { scope, dispatch }
}

const isInitializeResponse = (message: any): boolean => {
  return Boolean(message) && typeof message === 'object' && message.id === initializeId && ('result' in message || 'error' in message)
}

/**
 * Starts a bundled worker in this realm and connects it to `port`, using the
 * same `ready` / `initialize` handshake the renderer process uses for workers.
 */
export const launch = async ({ entry, name, port }: { entry: InProcessWorkerEntry; name: string; port: MessagePort }): Promise<void> => {
  const ready = Promise.withResolvers<void>()
  const initialized = Promise.withResolvers<void>()
  const { scope, dispatch } = createScope(name, (message: any) => {
    if (message === 'ready') {
      ready.resolve()
      return
    }
    if (isInitializeResponse(message)) {
      if (message.error) {
        initialized.reject(new Error(`Failed to initialize ${name}: ${message.error.message || message.error}`))
        return
      }
      initialized.resolve()
    }
  })
  let isLaunched = false
  // Avoid an unhandled rejection when the worker fails before it is ready.
  initialized.promise.catch(() => {})
  const handleError = (error: unknown): void => {
    if (isLaunched) {
      // Like an uncaught error inside a separate worker.
      console.error(error)
      return
    }
    ready.reject(error)
    initialized.reject(error)
  }
  try {
    Promise.resolve(entry.create(scope, scope)).catch(handleError)
  } catch (error) {
    handleError(error)
  }
  await ready.promise
  dispatch({
    jsonrpc: '2.0',
    id: initializeId,
    method: 'initialize',
    params: ['message-port', port],
  })
  await initialized.promise
  isLaunched = true
}
