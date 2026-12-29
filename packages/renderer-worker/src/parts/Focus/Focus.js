import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as BrowserWorkspaceFocus from '../BrowserWorkspaceFocus/BrowserWorkspaceFocus.js'
import * as Assert from '../Assert/Assert.ts'
import * as Browser from '../Browser/Browser.js'
import * as Context from '../Context/Context.js'
import * as ExtensionViewContext from '../ExtensionViewContext/ExtensionViewContext.js'
import * as FocusState from '../FocusState/FocusState.js'
import * as KeyBindingsState from '../KeyBindingsState/KeyBindingsState.js'
import * as WhenExpression from '../WhenExpression/WhenExpression.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

/**
 * The focus from before a menu was opened
 * @type {{ focusKey: number, contextKeys: readonly number[] } | undefined}
 */
let focusBeforeMenu

const getContextKeys = () => {
  // The contexts of extension views have string names and are restored separately.
  return Object.entries(Context.getAll())
    .filter(([key, value]) => value === true && Number.isInteger(Number(key)))
    .map(([key]) => Number(key))
}

/**
 * @param {number} focusKey
 * @param {number=} additionalFocusKey
 * @param {number=} uid - Optional: UID of the viewlet instance that is gaining focus
 * @param {string=} viewletModuleId - Optional: Module ID of the viewlet instance (e.g., 'EditorText', 'Explorer')
 */
export const setFocus = (focusKey, additionalFocusKey, uid, viewletModuleId) => {
  Assert.number(focusKey)
  if (focusKey === WhenExpression.FocusMenu && FocusState.get() !== WhenExpression.FocusMenu) {
    focusBeforeMenu = { focusKey: FocusState.get(), contextKeys: getContextKeys() }
  }
  Context.reset()
  ExtensionViewContext.restore()
  FocusState.set(focusKey)
  Context.set(FocusState.get(), true)
  if (additionalFocusKey) {
    Context.set(additionalFocusKey, true)
  }

  // Track the focused viewlet instance if provided
  if (typeof uid === 'number' && typeof viewletModuleId === 'string') {
    ViewletStates.setFocusedInstanceByType(uid, viewletModuleId)
    BrowserWorkspaceFocus.record(ApplicationRegistry.getOwner(uid), uid, viewletModuleId)
  }

  KeyBindingsState.update()
}

/**
 * @param {number} focusKey
 */
export const clearFocus = (focusKey) => {
  Assert.number(focusKey)
  if (FocusState.get() !== focusKey) {
    return
  }
  Context.remove(focusKey)
  FocusState.set(WhenExpression.Empty)
  KeyBindingsState.update()
}

/**
 * Ends the menu focus when the menu is closed. The view that gets the DOM focus
 * back does not always report its focus again, for example when its own state did
 * not change, and a stale menu context would make keys run commands of a closed menu.
 *
 * @param {boolean} restoreFocus - whether the element focused before the menu is focused again
 */
export const leaveMenuFocus = (restoreFocus) => {
  const previous = focusBeforeMenu
  focusBeforeMenu = undefined
  if (FocusState.get() !== WhenExpression.FocusMenu) {
    return
  }
  if (!restoreFocus || !previous) {
    clearFocus(WhenExpression.FocusMenu)
    return
  }
  Context.reset()
  ExtensionViewContext.restore()
  FocusState.set(previous.focusKey)
  for (const key of previous.contextKeys) {
    Context.set(key, true)
  }
  KeyBindingsState.update()
}

/**
 * @param {number} key
 * @param {number=} uid - Optional: UID of the viewlet instance
 * @param {string=} viewletModuleId - Optional: Module ID of the viewlet instance
 */
export const setAdditionalFocus = (key, uid, viewletModuleId) => {
  Context.set(key, true)

  // Track the focused viewlet instance if provided
  if (typeof uid === 'number' && typeof viewletModuleId === 'string') {
    ViewletStates.setFocusedInstanceByType(uid, viewletModuleId)
    BrowserWorkspaceFocus.record(ApplicationRegistry.getOwner(uid), uid, viewletModuleId)
  }

  KeyBindingsState.update()
}

/**
 * @param {number} key
 */
export const removeAdditionalFocus = (key) => {
  Context.remove(key)
  KeyBindingsState.update()
}

const getBrowserContextString = (browser) => {
  switch (browser) {
    case 'electron':
      return WhenExpression.BrowserElectron
    case 'firefox':
      return WhenExpression.BrowserFirefox
    case 'chromium':
      return WhenExpression.BrowserChromium
    default:
      return WhenExpression.Empty
  }
}

export const hydrate = async () => {
  // TODO is this the right place for browser context ?
  // maybe in env file / env service
  const browser = Browser.getBrowser()
  const key = getBrowserContextString(browser)
  Context.set(key, true)
  KeyBindingsState.update()
}
