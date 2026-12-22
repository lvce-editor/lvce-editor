import * as Json from '../Json/Json.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as SerializeObjects from '../SerializeObjects/SerializeObjects.js'
import * as WebStorageWrites from '../WebStorageWrites/WebStorageWrites.js'

export const clear = async (storageType) => {
  await WebStorageWrites.clear(storageType)
}

export const getAll = (storageType) => {
  return RendererProcess.invoke('WebStorage.getAll', storageType)
}

export const getText = async (storageType, key) => {
  const item = await RendererProcess.invoke(/* WebStorage.getItem */ 'WebStorage.getItem', /* storageType */ storageType, /* key */ key)
  return item || ''
}

const parseItem = (item) => {
  if (!item) {
    return undefined
  }
  try {
    return Json.parse(item)
  } catch {
    return undefined
  }
}

export const getJson = async (storageType, key) => {
  const item = await getText(storageType, key)
  return parseItem(item)
}

/**
 * Reads several items with one message
 * @param {number} storageType
 * @param {readonly string[]} keys
 * @returns {Promise<readonly any[]>} the values in the order of the keys
 */
export const getJsonItems = async (storageType, keys) => {
  const items = await RendererProcess.invoke('WebStorage.getItems', storageType, keys)
  return items.map(parseItem)
}

export const setText = async (storageType, key, value) => {
  await WebStorageWrites.write(storageType, [[key, value]])
}

export const setJson = async (storageType, key, value) => {
  const stringifiedValue = Json.stringifyCompact(value)
  await setText(storageType, key, stringifiedValue)
}

export const setJsonObjects = async (storageType, objects) => {
  const serializedObjects = SerializeObjects.serializeObjects(objects)
  await WebStorageWrites.write(storageType, Object.entries(serializedObjects))
}
