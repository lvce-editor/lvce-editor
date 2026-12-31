import * as InstanceStorage from '../InstanceStorage/InstanceStorage.js'
import * as WebStorageType from '../WebStorageType/WebStorageType.js'
import * as WebStorageWrites from '../WebStorageWrites/WebStorageWrites.js'

/**
 * Saved states that were read together for one workspace change
 * @type {{id: number, items: Map<string, () => Promise<any>>} | undefined}
 */
let snapshot

// Views start to handle a workspace change at the same time, so their states are read together.
// A view can also read its state later, e.g. when it applies the change again. A state that is
// written in the meantime must then be read again.
WebStorageWrites.onDidChange((storageType, key) => {
  if (!snapshot || storageType !== WebStorageType.LocalStorage) {
    return
  }
  if (key === null) {
    snapshot.items.clear()
  } else {
    snapshot.items.delete(key)
  }
})

const create = (id, keys) => {
  const promise = InstanceStorage.getJsonItems(keys)
  // each view that needs its state handles the error, but there might be none left
  promise.catch(() => {})
  const getItem = async (index) => {
    const items = await promise
    return items[index]
  }
  return { id, items: new Map(keys.map((key, index) => [key, () => getItem(index)])) }
}

/**
 * @param {number} id identifies the workspace change
 * @param {string} key
 * @param {readonly string[]} keys all keys that are needed for this workspace change
 */
export const getJson = async (id, key, keys) => {
  if (snapshot?.id !== id) {
    snapshot = create(id, keys)
  }
  const getItem = snapshot.items.get(key)
  return getItem ? getItem() : InstanceStorage.getJson(key)
}
