import * as RendererConnection from '../RendererConnection/RendererConnection.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'

/**
 * The last write per storage type and key. An equal write is skipped while its entry exists,
 * so entries are removed whenever the stored value might be different.
 * @type {Map<number, Map<string, {value: string, promise: Promise<void>}>>}
 */
const lastWrites = new Map()

/**
 * Called with the storage type and the changed key, or null when any key might have changed
 * @type {Set<(storageType: number, key: string | null) => void>}
 */
const changeListeners = new Set()

/**
 * @type {{failed: boolean} | undefined}
 */
let observation

const getLastWrites = (storageType) => {
  let writes = lastWrites.get(storageType)
  if (!writes) {
    writes = new Map()
    lastWrites.set(storageType, writes)
  }
  return writes
}

const notify = (storageType, key) => {
  for (const listener of changeListeners) {
    listener(storageType, key)
  }
}

export const onDidChange = (listener) => {
  changeListeners.add(listener)
}

export const reset = () => {
  lastWrites.clear()
  observation = undefined
}

RendererConnection.onDidReplace(reset)

// Another window can change a key without this worker noticing. Writes can only be skipped
// while those changes are reported, so nothing is remembered when observing fails.
const observeChanges = async () => {
  if (observation) {
    return
  }
  const current = { failed: false }
  observation = current
  try {
    await RendererProcess.invoke('WebStorage.observeChanges')
  } catch {
    current.failed = true
    if (observation === current) {
      lastWrites.clear()
    }
  }
}

const send = async (storageType, entries) => {
  if (entries.length === 1) {
    const [[key, value]] = entries
    await RendererProcess.invoke(/* WebStorage.setItem */ 'WebStorage.setItem', /* storageType */ storageType, /* key */ key, /* value */ value)
    return
  }
  await RendererProcess.invoke('WebStorage.setJsonObjects', storageType, Object.fromEntries(entries))
}

/**
 * Writes all changed entries with one message. Writes are sent immediately instead of being
 * collected with a timer, so that they are not lost when the window closes.
 * @param {number} storageType
 * @param {readonly (readonly [string, string])[]} entries
 */
export const write = async (storageType, entries) => {
  void observeChanges()
  const writes = getLastWrites(storageType)
  const changed = entries.filter(([key, value]) => writes.get(key)?.value !== value)
  // an equal write might still be in progress, and can still fail
  const promises = entries.filter((entry) => !changed.includes(entry)).map(([key]) => writes.get(key)?.promise)
  if (changed.length > 0) {
    const promise = send(storageType, changed)
    promises.push(promise)
    for (const [key, value] of changed) {
      if (observation?.failed) {
        writes.delete(key)
      } else {
        writes.set(key, { value, promise })
      }
      notify(storageType, key)
    }
    promise.catch(() => {
      for (const [key] of changed) {
        if (writes.get(key)?.promise === promise) {
          writes.delete(key)
        }
      }
    })
  }
  await Promise.all(promises)
}

export const clear = async (storageType) => {
  getLastWrites(storageType).clear()
  notify(storageType, null)
  await RendererProcess.invoke(/* WebStorage.clear */ 'WebStorage.clear', /* StorageType */ storageType)
}

/**
 * @param {number} storageType
 * @param {string | null} key null when the other window cleared the storage
 */
export const handleExternalChange = (storageType, key) => {
  if (key === null) {
    getLastWrites(storageType).clear()
  } else {
    getLastWrites(storageType).delete(key)
  }
  notify(storageType, key)
}
