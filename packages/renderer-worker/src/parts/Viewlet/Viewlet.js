import * as Command from '../Command/Command.js'
import * as QuickPickOpening from '../QuickPickOpening/QuickPickOpening.js'
import * as Assert from '../Assert/Assert.ts'
import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as DomEventListenerFunctions from '../DomEventListenerFunctions/DomEventListenerFunctions.js'
import * as ElectronBrowserView from '../ElectronBrowserView/ElectronBrowserView.js'
import * as FilterFocusCommands from '../FilterFocusCommands/FilterFocusCommands.js'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as Id from '../Id/Id.js'
import * as KeyBindingsState from '../KeyBindingsState/KeyBindingsState.js'
import * as LayoutWidgets from '../LayoutWidgets/LayoutWidgets.ts'
import * as Notification from '../Notification/Notification.js'
import * as Logger from '../Logger/Logger.js'
import * as RebaseState from '../RebaseState/RebaseState.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as SaveState from '../SaveState/SaveState.js'
import * as UpdateDynamicFocusContext from '../UpdateDynamicFocusContext/UpdateDynamicFocusContext.js'
import { VError } from '../VError/VError.js'
import * as ViewletCommandQueue from '../ViewletCommandQueue/ViewletCommandQueue.js'
import * as ViewletManager from '../ViewletManager/ViewletManager.js'
import * as ViewletManagerVisitor from '../ViewletManagerVisitor/ViewletManagerVisitor.js'
import * as ViewletModule from '../ViewletModule/ViewletModule.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'
import * as ViewletRenderScheduler from '../ViewletRenderScheduler/ViewletRenderScheduler.js'
import * as ViewletElectron from './ViewletElectron.js'

export const runLoadContentLater = (uid) => {
  // The opener signals this only after attaching and focusing the editor.
  // Provider work must never become part of the opening RPC's response.
  ViewletManager.runLoadContentLater(uid)
}

const getKeyBindingSetId = (instance, fallback) => {
  return instance.moduleId || fallback
}

const getCssDisposeCommands = (instance) => {
  if (!instance.cssLoaded) {
    return []
  }
  instance.cssLoaded = false
  return ViewletManagerVisitor.disposeInstance(instance.moduleId, instance.factory)
}

export const getTitle = (id) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance || typeof instance.factory.getTitle !== 'function') {
    return undefined
  }
  return instance.factory.getTitle(instance.state.uid)
}

// The root an editor renders its actions into, referenced by the main area's editor group header.
export const getActionsUid = (id) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance || !instance.ownsActionsRoot || typeof instance.actionsUid !== 'number') {
    return 0
  }
  return instance.actionsUid
}

// An actions root is disposed once, even when the instance is hidden first and disposed later.
const takeActionsRootDisposeCommands = (instance) => {
  if (!instance.ownsActionsRoot || typeof instance.actionsUid !== 'number' || instance.actionsUid <= 0 || instance.actionsRootDisposed) {
    return []
  }
  instance.actionsRootDisposed = true
  return [['Viewlet.dispose', instance.actionsUid]]
}

export const getDragData = () => {
  return RendererProcess.invoke('Viewlet.getDragData')
}

export const focusSelector = (id, selector) => {
  return RendererProcess.invoke('Viewlet.focusSelector', id, selector)
}

export const focus = async (id) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance) {
    return
  }
  const commands = []
  if (instance && instance.factory.focus) {
    const oldState = instance.state
    const newState = instance.factory.focus(oldState)
    commands.push(...ViewletManager.render(instance.factory, { ...oldState, commands: [] }, newState))
  }
  const oldInstance = ViewletStates.getFocusedInstance()
  if (oldInstance && oldInstance && oldInstance.factory.handleBlur) {
    const oldState = oldInstance.state
    const newState = oldInstance.factory.handleBlur(oldState)
    commands.push(...ViewletManager.render(oldInstance.factory, oldState, newState))
  }
  await RendererProcess.invoke('Viewlet.sendMultiple', commands)
}
// export const createOrFocus = async id=>{
//   const instance = state.instances[id] || await create(id)
// }

/**
 * @deprecated
 */
export const refreshInstance = async (instance, id) => {
  if (!instance) {
    return
  }
  if (instance.status === 'refreshing' || instance.status === 'disposed') {
    return
  }
  instance.status = 'refreshing'
  try {
    await instance.factory.refresh(instance.state)
  } catch (error) {
    if (instance.factory.handleError) {
      try {
        await instance.factory.handleError(error)
      } catch (innerError) {
        console.error(innerError)
        console.error(error)
        return
      }
    }
    // TODO use ErrorHandling.handleError
    // TODO show notification maybe
    console.error(error)
    instance.status = 'error'
    return
  }
  instance.status = 'refreshed'
}

// TODO should refresh instance?
/**
 * @deprecated
 */
export const refresh = async (id) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance) {
    return
  }
  await refreshInstance(instance, id)
}

export const reload = async (id) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance || instance.status === 'reloading' || instance.status === 'disposed' || typeof instance.factory.loadContent !== 'function') {
    return
  }
  instance.status = 'reloading'
  try {
    const oldState = instance.state
    const savedState = instance.factory.saveState ? await instance.factory.saveState(oldState) : undefined
    if (instance.factory.dispose) {
      await instance.factory.dispose(oldState)
    }
    const newState = await instance.factory.loadContent(oldState, savedState, { preserveFocus: true })
    Assert.object(newState)
    if (ViewletStates.getInstance(id) !== instance) {
      return
    }
    const commands = [...ViewletManager.render(instance.factory, instance.renderedState, newState)]
    if (instance.factory.contentLoaded) {
      const contentLoadedCommands = await instance.factory.contentLoaded(newState)
      Assert.array(contentLoadedCommands)
      commands.push(...contentLoadedCommands)
    }
    ViewletStates.setRenderedState(id, newState)
    const backgroundCommands = FilterFocusCommands.filterFocusCommands(commands)
    if (backgroundCommands.length > 0) {
      await RendererProcess.invoke('Viewlet.sendMultiple', backgroundCommands)
    }
    instance.loadContentLaterStarted = false
    instance.loadContentLaterPromise = undefined
    ViewletManager.runLoadContentLater(id)
    if (instance.factory.contentLoadedEffects) {
      await instance.factory.contentLoadedEffects(newState)
    }
    instance.status = 'loaded'
  } catch (error) {
    instance.status = 'error'
    throw error
  }
}

/**
 * @deprecated
 */
export const send = (id, method, ...args) => {
  // console.trace(`viewlet.send is deprecated`)
  const instance = ViewletStates.getInstance(id)
  if (!instance) {
    Logger.info('instance disposed', { id, method, args })
    return
  }
  const fn = instance.factory[method]
  Assert.fn(fn)
  fn(instance.state, ...args)
}

/**
 * @deprecated
 */
export const dispose = async (id, deferDom = false) => {
  if (!id) {
    Logger.warn('no instance to dispose')
    return
  }
  const instance = ViewletStates.getInstance(id)
  if (!instance) {
    Logger.info('instance may already be disposed')
    return
  }
  const instanceUid = instance.state.uid
  // TODO status should have enum
  instance.status = 'disposing'
  let deferredCommands
  try {
    if (!instance.factory) {
      throw new Error(`${id} is missing a factory function`)
    }
    const widgetDisposeCommands = LayoutWidgets.removeOwnedWidgets(instanceUid)
    if (instance.factory.saveState) {
      await SaveState.saveViewletState(id)
    }
    if (instance.factory.dispose) {
      await instance.factory.dispose(instance.state)
    }
    const cssDisposeCommands = getCssDisposeCommands(instance)
    const actionsDisposeCommands = takeActionsRootDisposeCommands(instance)
    if (deferDom) {
      deferredCommands = [...widgetDisposeCommands, ...actionsDisposeCommands, ['Viewlet.dispose', instanceUid], ...cssDisposeCommands]
    } else if (widgetDisposeCommands.length > 0 || actionsDisposeCommands.length > 0 || cssDisposeCommands.length > 0) {
      await RendererProcess.invoke('Viewlet.sendMultiple', [
        ...widgetDisposeCommands,
        ...actionsDisposeCommands,
        ['Viewlet.dispose', instanceUid],
        ...cssDisposeCommands,
      ])
    } else {
      await RendererProcess.invoke(/* Viewlet.dispose */ 'Viewlet.dispose', /* id */ instanceUid)
    }
    if (instance.factory.getKeyBindings) {
      KeyBindingsState.removeKeyBindings(getKeyBindingSetId(instance, instanceUid))
    }
  } catch (error) {
    console.error(error)
    // TODO use Error.cause once proper stack traces are supported by chrome
    throw new Error(`Failed to dispose viewlet ${id}: ${error}`)
  }
  instance.status = 'disposed'
  ViewletStates.remove(id)
  await GlobalEventBus.emitEvent(`Viewlet.dispose.${id}`)
  return deferredCommands
}

// Hidden runtime views can retain live sessions while releasing their container DOM.
export const hide = async (id) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance?.factory.hide) {
    return (await dispose(id, true)) || []
  }
  await instance.factory.hide(instance.state)
  instance.status = 'hidden'
  // Hidden views are replaced and never shown again, so their actions root goes with the view.
  return [...takeActionsRootDisposeCommands(instance), ['Viewlet.dispose', instance.state.uid], ...getCssDisposeCommands(instance)]
}

export const disposeFunctional = (id) => {
  try {
    if (!id) {
      Logger.warn('no instance to dispose')
      return []
    }
    const instance = ViewletStates.getInstance(id)
    if (!instance) {
      Logger.warn(`cannot dispose instance ${id} because it may already be disposed`)
      return []
    }
    // TODO status should have enum
    instance.status = 'disposing'
    if (!instance.factory) {
      throw new Error(`${id} is missing a factory function`)
    }
    if (instance.factory.dispose) {
      instance.factory.dispose(instance.state)
    }
    const uid = instance.state.uid
    Assert.number(uid)
    const commands = [
      ...LayoutWidgets.removeOwnedWidgets(uid),
      ...takeActionsRootDisposeCommands(instance),
      [/* Viewlet.dispose */ 'Viewlet.dispose', /* id */ uid],
      ...getCssDisposeCommands(instance),
    ]

    if (instance.factory.getKeyBindings) {
      KeyBindingsState.removeKeyBindings(getKeyBindingSetId(instance, id))
    }
    if (instance.factory.getChildren) {
      const children = instance.factory.getChildren(instance.state)
      for (const child of children) {
        if (child.id) {
          const applicationId = ApplicationRegistry.getOwner(uid)
          const childId = applicationId === undefined ? child.id : child.uid || ViewletStates.getInstance(child.id, applicationId)?.state.uid
          if (childId) {
            commands.push(...disposeFunctional(childId))
          }
        }
      }
    }
    if (instance.factory.getOwnedViewletIds) {
      const ownedViewletIds = instance.factory.getOwnedViewletIds(instance.state)
      for (const ownedViewletId of ownedViewletIds) {
        commands.push(...disposeFunctional(ownedViewletId))
      }
    }
    instance.status = 'disposed'
    ViewletStates.remove(id)
    ViewletStates.remove(uid)
    return commands
  } catch (error) {
    console.error(error)
    // TODO use Error.cause once proper stack traces are supported by chrome
    throw new Error(`Failed to dispose viewlet ${id}: ${error}`)
  }
}

export const showFunctional = async (id) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance.cssLoaded) {
    await ViewletManagerVisitor.loadInstance(instance.moduleId, instance.factory)
    instance.cssLoaded = true
  }
  const initialState = instance.factory.create()
  // TODO resize
  const commands = ViewletManager.render(instance.factory, initialState, instance.state)
  // TODO avoid side effect, instead return an array of
  // commands to send to shared process
  // @ts-ignore
  const promise = instance.factory.show(instance.state)
  return commands
}

// TODO hidden editors should not keep state in memory
// store hidden editor state in session storage or indexeddb
// when reopening the editor, retrieve the state from there
export const hideFunctional = (id) => {
  try {
    if (!id) {
      Logger.warn('no instance to dispose')
      return []
    }
    const instance = ViewletStates.getInstance(id)
    if (!instance) {
      Logger.warn(`cannot dispose instance ${id} because it may already be disposed`)
      return []
    }
    // TODO status should have enum
    instance.status = 'disposing'
    if (!instance.factory) {
      throw new Error(`${id} is missing a factory function`)
    }
    if (instance.factory.hide) {
      instance.factory.hide(instance.state)
      instance.status = 'hidden'
      return getCssDisposeCommands(instance)
    }
    if (instance.factory.dispose) {
      instance.factory.dispose(instance.state)
    }
    const uid = instance.state.uid
    Assert.number(uid)
    const commands = [
      ...LayoutWidgets.removeOwnedWidgets(uid),
      [/* Viewlet.dispose */ 'Viewlet.dispose', /* id */ uid],
      ...getCssDisposeCommands(instance),
    ]

    if (instance.factory.getKeyBindings) {
      KeyBindingsState.removeKeyBindings(getKeyBindingSetId(instance, id))
    }
    if (instance.factory.getChildren) {
      const children = instance.factory.getChildren(instance.state)
      for (const child of children) {
        if (child.id) {
          commands.push(...disposeFunctional(child.id))
        }
      }
    }
    if (instance.factory.getOwnedViewletIds) {
      const ownedViewletIds = instance.factory.getOwnedViewletIds(instance.state)
      for (const ownedViewletId of ownedViewletIds) {
        commands.push(...disposeFunctional(ownedViewletId))
      }
    }
    instance.status = 'disposed'
    ViewletStates.remove(id)
    ViewletStates.remove(uid)
    return commands
  } catch (error) {
    console.error(error)
    // TODO use Error.cause once proper stack traces are supported by chrome
    throw new Error(`Failed to dispose viewlet ${id}: ${error}`)
  }
}

/**
 * @deprecated
 */
export const replace = () => {}

export const resize = async (id, dimensions) => {
  Assert.number(id)
  Assert.object(dimensions)
  const instance = ViewletStates.getInstance(id)
  if (!instance || !instance.factory) {
    ViewletStates.setPendingResize(id, dimensions)
    return []
  }
  const resizeFn = instance.factory?.Commands?.resize || instance.factory.resize
  const oldState = instance.state
  let newState = oldState
  let commands = []
  if (!resizeFn) {
    if (instance.factory.hasFunctionalResize) {
      Logger.warn('cannot resize', id)
    }
    newState = { ...oldState, ...dimensions }
    commands = [['Viewlet.setBounds', id, dimensions.x, dimensions.y, dimensions.width, dimensions.height]]
  } else if (instance.factory.hasFunctionalResize) {
    newState = await resizeFn(oldState, dimensions)
    if ('newState' in newState) {
      throw new Error(`functional resize not supported in ${instance.factory.name}`)
    }
    if (instance.factory.resizeEffect) {
      // TODO handle promise rejection gracefully
      await instance.factory.resizeEffect(newState)
    }
    commands = [...ViewletManager.render(instance.factory, instance.state, newState)]
  } else if (typeof instance.factory.resize === 'function') {
    // deprecated
    const result = await instance.factory.resize(oldState, dimensions)
    newState = result.newState
    commands = result.commands
  }
  Assert.object(newState)
  Assert.array(commands)
  ViewletStates.setState(id, newState)
  return commands
}

export const handleFocusChange = (id, isFocused) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance || !instance.factory || !instance.factory.handleFocusChange) {
    return []
  }
  const oldState = instance.state
  const newState = instance.factory.handleFocusChange(oldState, isFocused)
  const commands = ViewletManager.render(instance.factory, instance.state, newState)
  Assert.object(newState)
  Assert.array(commands)
  ViewletStates.setState(id, newState)
  return commands
}

export const getState = (id) => {
  const instance = ViewletStates.getInstance(id)
  return instance.state
}

export const setStateFunctional = (id, newState) => {
  const instance = ViewletStates.getInstance(id)
  if (instance && instance.factory && instance.factory.hasFunctionalRender) {
    const oldState = instance.state
    const commands = ViewletManager.render(instance.factory, oldState, newState)
    instance.state = newState
    return commands
  }
  return []
}

export const setState = async (id, newState) => {
  const commands = setStateFunctional(id, newState)
  if (commands.length > 0) {
    await RendererProcess.invoke(/* Viewlet.sendMultiple */ 'Viewlet.sendMultiple', /* commands */ commands)
  }
}

export const getAllStates = () => {
  const states = Object.create(null)
  for (const [key, value] of Object.entries(ViewletStates.getAllInstances())) {
    states[key] = value.state
  }
  return states
}

export const openWidget = (moduleId, ...args) => {
  const focusedLayoutUid = ViewletStates.getFocusedInstanceByType(ViewletModuleId.Layout)
  const layout = ViewletStates.getState(focusedLayoutUid ?? ViewletModuleId.Layout)
  return openWidgetWithLayout(layout, moduleId, ...args)
}

export const openWidgetForApplication = (applicationId, moduleId, ...args) => {
  return openWidgetWithLayout(ViewletStates.getState(ViewletModuleId.Layout, applicationId), moduleId, ...args)
}

const openWidgetWithLayout = (layout, moduleId, ...args) => {
  if (moduleId === ViewletModuleId.QuickPick) {
    return QuickPickOpening.run(layout?.applicationId, () => loadWidgetWithLayout(layout, moduleId, ...args))
  }
  return loadWidgetWithLayout(layout, moduleId, ...args)
}

const loadWidgetWithLayout = async (layout, moduleId, ...args) => {
  const applicationId = moduleId === ViewletModuleId.QuickPick || moduleId === ViewletModuleId.Dialog ? layout?.applicationId : undefined
  const existingInstance = ViewletStates.getInstance(moduleId, applicationId)
  const type = args[0]
  if (ElectronBrowserView.isOpen() && moduleId === ViewletModuleId.QuickPick) {
    // TODO recycle quickpick instance
    if (existingInstance) {
      await ViewletElectron.closeWidgetElectronQuickPick(false)
    }
    return ViewletElectron.openElectronQuickPick(...args)
  }
  const isOwnedWidget = moduleId === ViewletModuleId.DefineKeyBinding && typeof args[0] === 'number'
  const disposeCommands = existingInstance && !isOwnedWidget ? disposeFunctional(existingInstance.state.uid) : []
  const childUid = Id.create()
  const commands = await ViewletManager.load({
    ...(applicationId !== undefined && { applicationId }),
    getModule: ViewletModule.load,
    id: moduleId,
    type: 0,
    // @ts-ignore
    uri: `quickPick://${type}`,
    show: false,
    focus: true,
    args,
    uid: childUid,
  })
  if (!commands) {
    throw new Error('expected commands to be of type array')
  }

  if (disposeCommands.length > 0) {
    commands.unshift(...disposeCommands)
  }
  const appendBeforeIndex = commands.findIndex((command) => {
    return (
      command[0] === 'Viewlet.commitPending' ||
      command[0] === 'Viewlet.focusElementByName' ||
      command[0] === 'Viewlet.focusSelector' ||
      command[0] === 'Viewlet.focusSelectorAfterRender'
    )
  })

  if (isOwnedWidget) {
    commands.splice(0, commands.length, ...LayoutWidgets.declareWidget(args[0], childUid, commands))
  } else {
    const append = ['Viewlet.append', layout.uid, childUid]
    if (appendBeforeIndex !== -1) {
      commands.splice(appendBeforeIndex, 0, append)
    } else {
      commands.push(['Viewlet.append', layout.uid, childUid])
    }
  }

  // TODO send focus changes to renderer process together with other message
  UpdateDynamicFocusContext.updateDynamicFocusContext(commands)
  commands.push(['Viewlet.focus', childUid])
  await RendererProcess.invoke('Viewlet.executeCommands', commands)
}

export const closeWidget = async (id) => {
  try {
    if (ElectronBrowserView.isOpen() && id === ViewletElectron.isQuickPickOpen()) {
      return ViewletElectron.closeWidgetElectronQuickPick()
    }
    const childInstance = ViewletStates.getInstance(id)
    if (!childInstance) {
      return
    }
    const child = childInstance.state
    const childUid = child.uid
    const applicationId = ApplicationRegistry.getOwner(childUid)
    const commands = disposeFunctional(childUid)
    await RendererProcess.invoke(/* Viewlet.dispose */ 'Viewlet.sendMultiple', commands)
    if (childInstance.moduleId === ViewletModuleId.QuickPick) {
      const mainInstance = ViewletStates.getInstance(ViewletModuleId.Main, applicationId)
      if (mainInstance) {
        await executeViewletCommand(mainInstance.state.uid, 'focus')
      }
    }
  } catch (error) {
    throw new VError(error, `Failed to close widget ${id}`)
  }
}

const getLazyImport = (module, fnName) => {
  if (module.LazyCommands && module.LazyCommands[fnName]) {
    return module.LazyCommands[fnName]
  }
  if (module.CommandsWithSideEffectsLazy && module.CommandsWithSideEffectsLazy[fnName]) {
    return module.CommandsWithSideEffectsLazy[fnName]
  }
  return undefined
}

const hasFn = (module, fnName) => {
  return Boolean(
    module.Commands?.[fnName] ||
    module.CommandsWithSideEffects?.[fnName] ||
    module.LazyCommands?.[fnName] ||
    module.CommandsWithSideEffectsLazy?.[fnName],
  )
}

const getFn = async (module, fnName) => {
  if (module.Commands && module.Commands[fnName]) {
    return module.Commands[fnName]
  }
  if (module.CommandsWithSideEffects && module.CommandsWithSideEffects[fnName]) {
    return module.CommandsWithSideEffects[fnName]
  }
  const lazyImport = getLazyImport(module, fnName)
  if (!lazyImport) {
    throw new Error(`Command ${module.name}.${fnName} not found in renderer worker`)
  }
  const importedModule = await lazyImport()
  const lazyFn = importedModule[fnName]
  if (!lazyFn) {
    throw new Error(`Command not found ${module.name}.${fnName}`)
  }
  return lazyFn
}

export const getFocusCommands = async (id) => {
  const instance = ViewletStates.getInstance(id)
  if (!instance || !hasFn(instance.factory, 'focus')) {
    return []
  }
  const focus = await getFn(instance.factory, 'focus')
  const oldState = instance.state
  const newState = await focus(oldState)
  if (oldState === newState) {
    return []
  }
  const commands = ViewletManager.render(instance.factory, instance.renderedState, newState)
  ViewletStates.setRenderedState(id, newState)
  return commands
}

const executeViewletCommandInternal = async (uid, fnName, args, expectedInstance) => {
  const instance = ViewletStates.getInstance(uid)
  if (expectedInstance && instance !== expectedInstance) return
  if (!instance) {
    // Worker render notifications can arrive or leave the command queue after disposal.
    if (fnName !== DomEventListenerFunctions.HandleBlur && fnName !== '__renderPending' && fnName !== 'updateGitIgnoredUris') {
      Logger.warn(`cannot execute ${fnName} instance not found ${uid}`)
    }
    return
  }
  const fn = await getFn(instance.factory, fnName)
  const oldState = instance.state
  const newState = await fn(oldState, ...args)
  if (newState === oldState) return
  if (ViewletStates.getInstance(uid) !== instance) return
  const nextState = 'newState' in newState ? newState.newState : newState
  const preparationCommands = instance.factory.prepareRender ? await instance.factory.prepareRender(nextState) : []
  const actualNewState = RebaseState.rebaseState(oldState, instance.state, nextState)
  if (oldState === actualNewState) {
    return
  }
  if (ViewletStates.getInstance(uid) !== instance) {
    return
  }
  const commands = [...preparationCommands, ...('newState' in newState ? newState.commands : [])]
  const renderedState = instance.renderedState
  commands.push(...ViewletManager.render(instance.factory, renderedState, actualNewState))
  UpdateDynamicFocusContext.updateDynamicFocusContext(commands)
  ViewletStates.setRenderedState(uid, actualNewState)
  if (commands.length > 0) {
    await RendererProcess.invoke(/* Viewlet.sendMultiple */ 'Viewlet.sendMultiple', /* commands */ commands)
  }
  if (ViewletStates.getInstance(uid) === instance && instance.factory.afterRender) {
    await instance.factory.afterRender(renderedState, actualNewState)
  }
}

export const executeViewletCommand = (uid, fnName, ...args) => {
  const instance = ViewletStates.getInstance(uid)
  if (instance?.factory.serializeCommands && !instance.factory.concurrentCommands?.includes(fnName)) {
    return ViewletCommandQueue.enqueue(uid, () => executeViewletCommandInternal(uid, fnName, args))
  }
  return executeViewletCommandInternal(uid, fnName, args)
}

const pendingRenderFocus = new WeakMap()

export const requestRender = (uid, preserveFocus = true) => {
  const instance = ViewletStates.getInstance(uid)
  if (!instance) return Promise.resolve()
  const pendingFocus = pendingRenderFocus.get(instance)
  pendingRenderFocus.set(instance, pendingFocus === undefined ? preserveFocus : pendingFocus && preserveFocus)
  return ViewletRenderScheduler.schedule(instance, () => {
    const keepFocus = pendingRenderFocus.get(instance)
    pendingRenderFocus.delete(instance)
    const args = keepFocus === false ? [false] : []
    const render = () => executeViewletCommandInternal(uid, '__renderPending', args, instance)
    return instance.factory.serializeCommands ? ViewletCommandQueue.enqueue(uid, render) : render()
  })
}

// @ts-ignore
export const disposeWidgetWithValue = async (id, value) => {
  try {
    if (!id) {
      Logger.warn('no instance to dispose')
      return []
    }
    const instance = ViewletStates.getInstance(id)
    if (!instance) {
      Logger.warn(`cannot dispose instance ${id} because it may already be disposed`)
      return []
    }
    // TODO status should have enum
    instance.status = 'disposing'
    if (!instance.factory) {
      throw new Error(`${id} is missing a factory function`)
    }
    if (instance.factory.dispose) {
      instance.factory.dispose(instance.state)
    }
    const { parentUid, uid } = instance.state
    Assert.number(uid)
    const commands = [...LayoutWidgets.removeWidget(uid), ...getCssDisposeCommands(instance)]
    if (instance.factory.getKeyBindings) {
      KeyBindingsState.removeKeyBindings(getKeyBindingSetId(instance, uid))
    }
    if (instance.factory.getChildren) {
      const children = instance.factory.getChildren(instance.state)
      for (const child of children) {
        if (child.id) {
          commands.push(...disposeFunctional(child.id))
        }
      }
    }
    if (instance.factory.getOwnedViewletIds) {
      const ownedViewletIds = instance.factory.getOwnedViewletIds(instance.state)
      for (const ownedViewletId of ownedViewletIds) {
        commands.push(...disposeFunctional(ownedViewletId))
      }
    }
    instance.status = 'disposed'
    ViewletStates.remove(id)
    ViewletStates.remove(uid)
    await RendererProcess.invoke('Viewlet.sendMultiple', commands)
    // return commands
    const parentInstance = ViewletStates.getByUid(parentUid) || ViewletStates.getInstance(ViewletModuleId.KeyBindings)
    if (!parentInstance) {
      return
    }
    if (!hasFn(parentInstance.factory, 'handleDefineKeyBindingDisposed')) {
      return
    }
    await executeViewletCommand(parentInstance.state.uid, 'handleDefineKeyBindingDisposed', value)
  } catch (error) {
    console.error(error)
    // TODO use Error.cause once proper stack traces are supported by chrome
    throw new Error(`Failed to dispose viewlet ${id}: ${error}`)
  }
}

// Save the document belonging to this exact tab, including extension-backed documents.
export const save = async (uid, skipFormatting = false) => {
  const instance = ViewletStates.getByUid(uid)
  if (!instance) {
    throw new Error(`cannot save missing view ${uid}`)
  }
  if (instance.moduleId !== ViewletModuleId.ExtensionView) {
    return skipFormatting ? Command.execute('Editor.save', uid, true) : Command.execute('Editor.save', uid)
  }
  try {
    await executeViewletCommand(uid, 'save')
  } catch (error) {
    try {
      await Notification.create('error', `Failed to save document: ${error instanceof Error ? error.message : error}`)
    } catch (notificationError) {
      console.error(notificationError)
    }
    throw error
  }
  return { modified: instance.state.modified !== false }
}

// Workers may need to commit a widget change before awaiting a modal command.
// Reconcile here instead of reentering the component's active command queue.
export const applyCommands = async (commands) => {
  const reconciled = LayoutWidgets.reconcile(commands)
  UpdateDynamicFocusContext.updateDynamicFocusContext(reconciled)
  await RendererProcess.invoke('Viewlet.sendMultiple', reconciled)
}
