import * as CacheStorage from '../CacheStorage/CacheStorage.js'
import * as Logger from '../Logger/Logger.js'
import * as WebStorage from '../WebStorage/WebStorage.js'
import * as WebStorageType from '../WebStorageType/WebStorageType.js'

const cleanupInterval = 7 * 24 * 60 * 60 * 1000
const lastCleanupKey = 'cacheStorage.lastCleanup'

const isDisabled = (href) => new URL(href).searchParams.has('noCacheCleanup')

export const shouldRunCleanup = (href, isTestRun, cleanupEnabled = true) => cleanupEnabled && !isTestRun && !isDisabled(href)

export const shouldClean = (lastCleanup, now) => {
  if (!lastCleanup) {
    return true
  }
  const legacyTimestamp = Number(lastCleanup)
  const parsedLastCleanup = Number.isNaN(legacyTimestamp) ? Date.parse(lastCleanup) : legacyTimestamp
  return !Number.isFinite(parsedLastCleanup) || parsedLastCleanup > now || now - parsedLastCleanup >= cleanupInterval
}

export const cleanExpiredCacheEntries = async (now = Date.now()) => {
  try {
    const lastCleanup = await WebStorage.getText(WebStorageType.LocalStorage, lastCleanupKey)
    if (!shouldClean(lastCleanup, now)) {
      return
    }
    await CacheStorage.deleteExpiredEntries(now)
    await WebStorage.setText(WebStorageType.LocalStorage, lastCleanupKey, new Date(now).toISOString())
  } catch (error) {
    Logger.warn(`Failed to clean expired cache entries: ${error}`)
  }
}
