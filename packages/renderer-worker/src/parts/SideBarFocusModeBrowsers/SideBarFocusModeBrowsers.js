import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as PlatformType from '../PlatformType/PlatformType.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

// Electron paints Simple Browser pages as native views above the workbench DOM. The side bar focus
// layouts (board and AI-native chat) only remove the main area and previews from the DOM, so their
// native views must be hidden explicitly and shown again once the IDE layout is restored.
const hiddenBrowserUids = new Map()

const getVisibleBrowsers = (applicationId) =>
  [...new Set(ViewletStates.getValues())].filter(
    (instance) =>
      instance.moduleId === ViewletModuleId.SimpleBrowser &&
      instance.status !== 'hidden' &&
      ApplicationRegistry.getOwner(instance.state.uid) === applicationId,
  )

const hideBrowsers = async (applicationId) => {
  const hidden = hiddenBrowserUids.get(applicationId) || new Set()
  for (const browser of getVisibleBrowsers(applicationId)) {
    if (!browser.factory.hide) continue
    await browser.factory.hide(browser.state)
    hidden.add(browser.state.uid)
  }
  if (hidden.size > 0) hiddenBrowserUids.set(applicationId, hidden)
}

const showBrowsers = async (applicationId, uids) => {
  const hidden = hiddenBrowserUids.get(applicationId)
  for (const uid of uids) {
    hidden.delete(uid)
    const browser = ViewletStates.getByUid(uid)
    // Inactive editor tabs stay hidden; their own tab activation shows them again.
    if (!browser || browser.moduleId !== ViewletModuleId.SimpleBrowser || browser.status === 'hidden' || !browser.factory.show) continue
    await browser.factory.show(browser.state)
  }
  if (hidden.size === 0) hiddenBrowserUids.delete(applicationId)
}

export const afterRender = async (oldState, newState) => {
  if (newState.platform !== PlatformType.Electron) return
  const { applicationId } = newState
  if (newState.sideBarFocusMode) {
    if (!oldState.sideBarFocusMode) await hideBrowsers(applicationId)
    return
  }
  const hidden = hiddenBrowserUids.get(applicationId)
  if (!hidden) return
  // Leaving a focus layout into full width shows only the expanded browser; the others
  // stay hidden until full width restores the IDE layout.
  const fullWidthUid = newState.browserFullWidth?.browserUid
  const uids = newState.browserFullWidth ? [...hidden].filter((uid) => uid === fullWidthUid) : [...hidden]
  await showBrowsers(applicationId, uids)
}

export const getHiddenBrowserUids = (applicationId) => [...(hiddenBrowserUids.get(applicationId) || [])]

export const reset = () => {
  hiddenBrowserUids.clear()
}
