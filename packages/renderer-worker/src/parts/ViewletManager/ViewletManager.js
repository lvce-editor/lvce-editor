// @ts-nocheck
import * as InvokeViewletEvent from '../InvokeViewletEvent/InvokeViewletEvent.js'
import * as ApplyLatestChangeLast from '../ApplyLatestChangeLast/ApplyLatestChangeLast.js'
import * as Assert from '../Assert/Assert.ts'
import * as ApplicationPreferences from '../ApplicationPreferences/ApplicationPreferences.ts'
import * as GetScrollSpeed from '../GetScrollSpeed/GetScrollSpeed.ts'
import * as Preferences from '../Preferences/Preferences.js'
import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as FilterFocusCommands from '../FilterFocusCommands/FilterFocusCommands.js'
import * as Command from '../Command/Command.js'
import * as ErrorHandling from '../ErrorHandling/ErrorHandling.js'
import * as EventListenerSets from '../EventListenerSets/EventListenerSets.ts'
import { CancelationError } from '../Errors/CancelationError.js'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as GetViewletErrorMessage from '../GetViewletErrorMessage/GetViewletErrorMessage.js'
import * as GetViewletErrorVirtualDom from '../GetViewletErrorVirtualDom/GetViewletErrorVirtualDom.js'
import * as Id from '../Id/Id.js'
import * as KeyBindingsState from '../KeyBindingsState/KeyBindingsState.js'
import * as LayoutWidgets from '../LayoutWidgets/LayoutWidgets.ts'
import * as Logger from '../Logger/Logger.js'
import * as MenuEntriesRegistryState from '../MenuEntriesRegistryState/MenuEntriesRegistryState.js'
import * as MouseActions from '../MouseActions/MouseActions.ts'
import * as NameAnonymousFunction from '../NameAnonymousFunction/NameAnonymousFunction.js'
import * as PrettyError from '../PrettyError/PrettyError.js'
import * as RebaseState from '../RebaseState/RebaseState.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as SaveState from '../SaveState/SaveState.js'
import { updateDynamicFocusContext } from '../UpdateDynamicFocusContext/UpdateDynamicFocusContext.js'
import * as ViewletCommandQueue from '../ViewletCommandQueue/ViewletCommandQueue.js'
import * as ViewletManagerVisitor from '../ViewletManagerVisitor/ViewletManagerVisitor.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

// Viewlets that other components address before their first load completes. A viewlet joins ViewletStates only
// once its content is loaded, so commands and global events sent while it loads would otherwise find no instance.
const trackedPendingLoadIds = new Set(['Main', ViewletModuleId.SideBar])

const pendingTrackedLoads = new Set()

/**
 * Resolves once the pending load of the given viewlet, if any, has finished.
 * @param {string} id
 * @param {string|undefined} applicationId
 */
export const waitForPendingLoad = async (id, applicationId) => {
  const pending = [...pendingTrackedLoads].find((load) => load.id === id && (applicationId === undefined || load.applicationId === applicationId))
  await pending?.ready
}

const waitForMainShell = async (id, applicationId) => {
  if (id !== 'Main') return
  await waitForPendingLoad(id, applicationId)
}

export const state = {
  pendingModules: Object.create(null),
}

const runLoadContentLaterWithErrorHandling = async (loadContentLater, viewletState) => {
  try {
    await loadContentLater(viewletState)
  } catch (error) {
    try {
      await ErrorHandling.handleError(error)
    } catch (error) {
      console.error(error)
    }
  }
}

export const runLoadContentLater = (uid) => {
  const instance = ViewletStates.getInstance(uid)
  const loadContentLater = instance?.factory?.Commands?.loadContentLater
  if (!loadContentLater || instance.loadContentLaterStarted) {
    return instance?.loadContentLaterPromise
  }
  instance.loadContentLaterStarted = true
  instance.loadContentLaterPromise = runLoadContentLaterWithErrorHandling(loadContentLater, instance.state)
  void instance.loadContentLaterPromise
  return instance.loadContentLaterPromise
}

export const waitForLoadContentLater = async (uid) => {
  const instance = ViewletStates.getInstance(uid)
  await instance?.loadContentLaterPromise
}

export const runLoadContentLaterForCreatedViewlets = (commands) => {
  for (const command of commands) {
    if (
      (command[0] === 'Viewlet.create' || command[0] === 'Viewlet.createFunctionalRoot') &&
      !ViewletStates.getInstance(command[2])?.deferLoadContentLater
    ) {
      runLoadContentLater(command[2])
    }
  }
}

const ViewletState = {
  Default: 0,
  ModuleLoaded: 1,
  ContentLoaded: 2,
  RendererProcessViewletLoaded: 3,
  ContentRendered: 4,
  Appended: 5,
}

const kCreate = 'Viewlet.create'
const kCreateFunctionalRoot = 'Viewlet.createFunctionalRoot'
const kAppend = 'Viewlet.append'
const kSendMultiple = 'Viewlet.sendMultiple'
const kLoadModule = 'Viewlet.loadModule'
const kLoad = 'Viewlet.load'
const kSetBounds = 'Viewlet.setBounds'
const kAppendViewlet = 'Viewlet.appendViewlet'
const kHandleError = 'Viewlet.handleError'
const kDispose = 'Viewlet.dispose'

const runFnInternal = async (instance, id, key, fn, args) => {
  if (!instance) {
    Logger.info(`cannot execute viewlet command ${id}.${key}: no active instance for ${id}`)
    return
  }
  id = instance.state.uid
  if (instance.factory && instance.factory.hasFunctionalRender) {
    const oldState = instance.state
    const newState = await fn(oldState, ...args)
    if (ViewletStates.getByUid(id) !== instance) {
      return
    }

    if (
      key === 'getActiveSideBarView' ||
      key === 'getActiveSecondarySideBarView' ||
      key === 'getSideBarViewInfo' ||
      key === 'getSideBarViewTitle' ||
      key === 'getActivePanelView' ||
      key === 'getAllQuickPickMenuEntries' ||
      key === 'getAssetDir' ||
      key === 'getBackendUrl' ||
      key === 'getBadgeCounts' ||
      key === 'getHref' ||
      key === 'getCommit' ||
      key === 'getCommitDate' ||
      key === 'getModuleId' ||
      key === 'getProductNameLong' ||
      key === 'getSideBarPosition' ||
      key === 'getSideBarVisible' ||
      key === 'getStatusBarVisible' ||
      key === 'getUserInfo' ||
      key === 'getPayload' ||
      key === 'getResponse' ||
      key === 'getVersion' ||
      key === 'getPlatform'
    ) {
      return newState
    }
    Assert.object(newState)
    // console.log({ fn, newState })
    if (oldState === newState) {
      return
    }
    const renderedState = instance.renderedState
    const rebasedState = RebaseState.rebaseState(oldState, instance.state, newState)
    const commands = render(instance.factory, renderedState, rebasedState, rebasedState.uid || id)
    updateDynamicFocusContext(commands)
    ViewletStates.setRenderedState(id, rebasedState)
    await RendererProcess.invoke(/* Viewlet.sendMultiple */ kSendMultiple, /* commands */ commands)
    runLoadContentLaterForCreatedViewlets(commands)
    if (ViewletStates.getInstance(id) === instance && instance.factory.afterRender) {
      await instance.factory.afterRender(renderedState, rebasedState)
    }
  } else {
    return fn(instance.state, ...args)
  }
}

const runFnWithSideEffectInternal = async (instance, id, key, fn, ...args) => {
  if (!instance) {
    Logger.info(`cannot execute viewlet command ${id}.${key}: no active instance for ${id}`)
    return
  }
  id = instance.state.uid
  const oldState = instance.state
  const result = await fn(oldState, ...args)
  if (ViewletStates.getByUid(id) !== instance) {
    return
  }
  const { newState, commands } = result
  Assert.object(newState)
  const latestState = instance.state
  const rebasedState = RebaseState.rebaseState(oldState, latestState, newState)
  const renderedState = instance.renderedState
  if (oldState !== newState) {
    commands.push(...render(instance.factory, renderedState, rebasedState))
    ViewletStates.setRenderedState(id, rebasedState)
  }
  if (commands.length === 0) {
    return
  }
  updateDynamicFocusContext(commands)
  await RendererProcess.invoke(/* Viewlet.sendMultiple */ kSendMultiple, /* commands */ commands)
  runLoadContentLaterForCreatedViewlets(commands)
  if (ViewletStates.getByUid(id) === instance && instance.factory.afterRender) {
    await instance.factory.afterRender(oldState, rebasedState)
  }
}

// Named commands, shortcuts, and DOM commands must finish rendering and effects in one queue.
const runWithCommandQueue = (instance, key, callback) => {
  if (!instance?.factory?.serializeCommands || instance.factory.concurrentCommands?.includes(key)) return callback()
  const uid = instance.state.uid
  return ViewletCommandQueue.enqueue(uid, () => {
    if (ViewletStates.getByUid(uid) !== instance) return
    return callback()
  })
}

const runFn = (instance, id, key, fn, args) => runWithCommandQueue(instance, key, () => runFnInternal(instance, id, key, fn, args))

const runFnWithSideEffect = (instance, id, key, fn, ...args) =>
  runWithCommandQueue(instance, key, () => runFnWithSideEffectInternal(instance, id, key, fn, ...args))

// TODO maybe wrapViewletCommand should accept module instead of id string
// then check if instance.factory matches module -> only compare reference (int) instead of string
// should be faster
const wrapViewletCommand = (id, key, fn) => {
  Assert.string(id)
  Assert.fn(fn)
  if (fn.requiresInstance === false) {
    return fn
  }
  if (fn.targetUid) {
    return async (uid, ...args) => {
      const instance = ViewletStates.getByUid(uid)
      if (!instance || instance.factory.Commands?.[key] !== fn) return
      return runFn(instance, uid, key, fn, args)
    }
  }
  if (fn.returnValue) {
    const wrappedViewletCommand = async (...args) => {
      // Get the focused instance of this type, or fall back to first instance
      const focusedUid = ViewletStates.getFocusedInstanceByType(id)
      let activeInstance
      if (focusedUid) {
        activeInstance = ViewletStates.getByUid(focusedUid)
      }
      if (!activeInstance) {
        // Fallback to first instance if none focused
        activeInstance = ViewletStates.getInstance(id)
      }
      const result = await fn(activeInstance.state, ...args)
      return result
    }
    return wrappedViewletCommand
  }
  const wrappedViewletCommand = async (...args) => {
    if (fn.acceptsTargetUid && typeof args[0] === 'number') {
      const [uid, ...commandArgs] = args
      const instance = ViewletStates.getByUid(uid)
      if (!instance || instance.factory.Commands?.[key] !== fn) return
      return runFn(instance, uid, key, fn, commandArgs)
    }
    // Get the focused instance of this type, or fall back to first instance
    const focusedUid = ViewletStates.getFocusedInstanceByType(id)
    let activeInstance
    if (focusedUid) {
      activeInstance = ViewletStates.getByUid(focusedUid)
    }
    if (!activeInstance) {
      // Fallback to first instance if none focused
      await waitForMainShell(id)
      activeInstance = ViewletStates.getInstance(id)
    }
    const result = await runFn(activeInstance, id, key, fn, args)
    return result
  }
  NameAnonymousFunction.nameAnonymousFunction(wrappedViewletCommand, `${id}/${key}`)
  return wrappedViewletCommand
}

const wrapViewletCommandWithSideEffect = (id, key, fn) => {
  const wrappedViewletCommand = async (...args) => {
    // Get the focused instance of this type, or fall back to first instance
    const focusedUid = ViewletStates.getFocusedInstanceByType(id)
    let activeInstance
    if (focusedUid) {
      activeInstance = ViewletStates.getByUid(focusedUid)
    }
    if (!activeInstance) {
      // Fallback to first instance if none focused
      activeInstance = ViewletStates.getInstance(id)
    }
    await runFnWithSideEffect(activeInstance, id, key, fn, ...args)
  }
  NameAnonymousFunction.nameAnonymousFunction(wrappedViewletCommand, key)
  return wrappedViewletCommand
}

const wrapViewletCommandLazy = (id, key, importFn) => {
  const lazyCommand = async (...args) => {
    const module = await importFn()
    const fn = module[key]
    if (typeof fn !== 'function') {
      throw new TypeError(`${id}.${key} is not a function`)
    }
    const activeInstance = ViewletStates.getInstance(id)
    await runFn(activeInstance, id, key, fn, args)
  }
  NameAnonymousFunction.nameAnonymousFunction(lazyCommand, `${id}/lazy/${key}`)
  return lazyCommand
}

const wrapViewletCommandWithSideEffectLazy = (id, key, importFn) => {
  const lazyCommand = async (...args) => {
    const module = await importFn()
    const fn = module[key]
    if (typeof fn !== 'function') {
      throw new TypeError(`${id}.${key} is not a function`)
    }
    const activeInstance = ViewletStates.getInstance(id)
    await runFnWithSideEffect(activeInstance, id, key, fn, ...args)
  }
  NameAnonymousFunction.nameAnonymousFunction(lazyCommand, `${id}/lazy/${key}`)
  return lazyCommand
}

export const executeForApplication = async (applicationId, command, ...args) => {
  ApplicationRegistry.get(applicationId)
  const separator = command.indexOf('.')
  const moduleId = command.slice(0, separator)
  const key = command.slice(separator + 1)
  if (!ViewletStates.getInstance(moduleId, applicationId)) {
    await waitForMainShell(moduleId, applicationId)
  }
  const instance = ViewletStates.getInstance(moduleId, applicationId)
  if (!instance) {
    throw new Error(`No ${moduleId} instance in application ${applicationId}`)
  }
  const module = instance.factory
  const lazyImport = module.LazyCommands?.[key] || module.CommandsWithSideEffectsLazy?.[key]
  const fn = module.Commands?.[key] || module.CommandsWithSideEffects?.[key] || (lazyImport && (await lazyImport())[key])
  if (typeof fn !== 'function') {
    throw new Error(`Viewlet command not found: ${command}`)
  }
  if (ViewletStates.getInstance(instance.state.uid, applicationId) !== instance) {
    throw new CancelationError()
  }
  if (fn.returnValue) {
    return fn(instance.state, ...args)
  }
  if (module.CommandsWithSideEffects?.[key] || module.CommandsWithSideEffectsLazy?.[key]) {
    return runFnWithSideEffect(instance, instance.state.uid, key, fn, ...args)
  }
  return runFn(instance, instance.state.uid, key, fn, args)
}
/**
 *
 * @param {()=>any} getModule
 * @returns
 */
export const create = (getModule, id, parentUid, uri, x, y, width, height) => {
  Assert.fn(getModule)
  Assert.string(id)
  Assert.number(parentUid)
  Assert.string(uri)
  Assert.number(x)
  Assert.number(y)
  Assert.number(width)
  Assert.number(height)
  return {
    type: 0,
    getModule,
    id,
    parentUid,
    uri,
    x,
    y,
    width,
    height,
  }
}

const getRenderCommands = (module, oldState, newState, uid = newState.uid || module.name, parentId, eventListeners, actionsUid) => {
  const commands = []
  if (module.renderActions && !module.renderActions.isEqual(oldState, newState)) {
    const actionsCommands = module.renderActions.apply(oldState, newState)
    if (typeof actionsUid === 'number' && actionsUid > 0) {
      commands.push(['Viewlet.setDom2', actionsUid, actionsCommands])
    } else if (parentId) {
      const parentInstance = ViewletStates.getInstance(parentId)
      if (parentInstance?.factory?.setActionsDom) {
        const result = parentInstance.factory.setActionsDom(parentInstance.state, actionsCommands, uid, eventListeners)
        if (result.handled) {
          const oldParentRenderedState = parentInstance.renderedState
          const newParentState = {
            ...parentInstance.state,
            ...result.statePatch,
          }
          const newParentRenderedState = {
            ...oldParentRenderedState,
            ...result.statePatch,
          }
          parentInstance.state = newParentState
          parentInstance.renderedState = newParentRenderedState
          commands.push(...result.commands)
          if (result.renderParent) {
            commands.push(...getRenderCommands(parentInstance.factory, oldParentRenderedState, newParentRenderedState, parentId))
          }
        } else {
          commands.push(['Viewlet.send', parentId, 'setActionsDom', actionsCommands, uid])
        }
      } else {
        commands.push(['Viewlet.send', parentId, 'setActionsDom', actionsCommands, uid])
      }
    } else {
      // TODO
      // console.warn('parent id not found')
    }
  }

  if (module.renderTitle && !module.renderTitle.isEqual(oldState, newState)) {
    const title = module.renderTitle.apply(oldState, newState)
    if (parentId > 0) {
      const parentInstance = ViewletStates.getInstance(parentId)
      if (parentInstance?.factory?.handleChildTitleChange) {
        parentInstance.factory.handleChildTitleChange(parentInstance.state, uid, title)
      } else if (parentInstance?.factory?.setChildTitle) {
        const oldParentState = parentInstance.state
        const oldParentRenderedState = parentInstance.renderedState
        const newParentState = parentInstance.factory.setChildTitle(oldParentState, uid, title)
        if (newParentState !== oldParentState) {
          const newParentRenderedState = parentInstance.factory.setChildTitle(oldParentRenderedState, uid, title)
          parentInstance.state = newParentState
          parentInstance.renderedState = newParentRenderedState
          commands.push(
            ...getRenderCommands(
              parentInstance.factory,
              oldParentRenderedState,
              newParentRenderedState,
              newParentRenderedState.uid,
              newParentRenderedState.parentUid,
            ),
          )
        }
      } else if (parentInstance?.factory?.setTitle && parentInstance.state.childUid === uid) {
        const oldParentRenderedState = parentInstance.renderedState
        parentInstance.state = parentInstance.factory.setTitle(parentInstance.state, title)
        const newParentRenderedState = parentInstance.factory.setTitle(oldParentRenderedState, title)
        parentInstance.renderedState = newParentRenderedState
        commands.push(
          ...getRenderCommands(
            parentInstance.factory,
            oldParentRenderedState,
            newParentRenderedState,
            newParentRenderedState.uid,
            newParentRenderedState.parentUid,
          ),
        )
      } else if (!parentInstance || parentInstance.factory?.setTitle) {
        commands.push(['Viewlet.send', parentId, 'setTitle', title])
      }
    }
  }

  if (module.getBadgeCount && parentId) {
    const badgeCount = module.getBadgeCount(newState)
    const parentInstance = ViewletStates.getInstance(parentId)
    const childInstance = ViewletStates.getInstance(uid)
    if (parentInstance && parentInstance.factory.setBadgeCount) {
      const oldState = parentInstance.state
      const newParentState = parentInstance.factory.setBadgeCount(oldState, childInstance.factory.name, badgeCount)
      ViewletStates.setState(parentId, newParentState)
      commands.push(...getRenderCommands(parentInstance.factory, oldState, newParentState))
    }
  }
  if (Array.isArray(module.render)) {
    for (const item of module.render) {
      if (!item.isEqual(oldState, newState)) {
        const command = item.apply(oldState, newState)
        if (command.length === 0) {
          continue
        }
        if (item.multiple) {
          commands.push(...command)
          continue
        }
        if (command[0] === 'Viewlet.setDom2') {
          command.splice(1, 0, uid)
        } else if (command[0] === 'Viewlet.setDom') {
          command.splice(1, 0, uid)
        } else if (command[0] === 'Viewlet.setPatches' || command[0] === 'Viewlet.setTreePatches') {
          command.splice(1, 0, uid)
        } else if (command[0] !== 'Viewlet.send' && command[0] !== 'Viewlet.ariaAnnounce' && command[0] !== 'Viewlet.createFunctionalRoot') {
          command.unshift('Viewlet.send', uid)
        }
        commands.push(command)
      }
    }
    return commands
  }
  if (module.render) {
    return module.render(oldState, newState)
  }
  return commands
}

const getRenderActionCommands = (module, oldState, newState, uid = newState.uid || module.name) => {
  if (module.renderActions) {
    if (module.renderActions.isEqual(oldState, newState)) {
      return []
    }
    return module.renderActions.apply(oldState, newState)
  }
  return []
}

const getRenderTitleCommands = (module, oldState, newState, uid = newState.uid || module.name) => {
  if (module.renderTitle) {
    if (module.renderTitle.isEqual(oldState, newState)) {
      return []
    }
    return module.renderTitle.apply(oldState, newState)
  }
  return []
}

const registerWrappedCommand = (moduleName, key, wrappedCommand) => {
  if (key.startsWith(moduleName)) {
    Command.register(key, wrappedCommand)
  } else {
    // TODO rename editorText to editor
    if (moduleName === 'EditorText') {
      if (key.includes('.')) {
        Command.register(key, wrappedCommand)
      } else {
        Command.register(`Editor.${key}`, wrappedCommand)
      }
    } else {
      if (key.includes('.')) {
        Command.register(key, wrappedCommand)
      } else {
        Command.register(`${moduleName}.${key}`, wrappedCommand)
      }
    }
  }
}

const registerWrappedCommands = (object, id, wrapFn) => {
  for (const [key, value] of Object.entries(object)) {
    const wrappedCommand = wrapFn(id, key, value)
    registerWrappedCommand(id, key, wrappedCommand)
  }
}

const maybeRegisterWrappedCommands = async (id, module) => {
  if (module.Commands) {
    registerWrappedCommands(module.Commands, id, wrapViewletCommand)
  }
  if (module.getCommands) {
    const commands = await module.getCommands()
    registerWrappedCommands(commands, id, wrapViewletCommand)
  }
  if (module.CommandsWithSideEffects) {
    registerWrappedCommands(module.CommandsWithSideEffects, id, wrapViewletCommandWithSideEffect)
  }
  if (module.CommandsWithSideEffectsLazy) {
    registerWrappedCommands(module.CommandsWithSideEffectsLazy, id, wrapViewletCommandWithSideEffectLazy)
  }
  if (module.LazyCommands) {
    registerWrappedCommands(module.LazyCommands, id, wrapViewletCommandLazy)
  }
}

const workspaceChangeEvent = 'workspace.change'
const workspaceChangeModuleNames = new Set()

const getSavedStateAfterWorkspaceChange = (event, name) => {
  // Other events, e.g. workspace.titleChange, are sent before the workspace has changed,
  // when only the state of the previous workspace could be read.
  if (event !== workspaceChangeEvent) {
    return undefined
  }
  const activeNames = [...workspaceChangeModuleNames].filter((name) => ViewletStates.getInstance(name))
  return SaveState.getSavedViewletStateAfterWorkspaceChange(name, activeNames)
}

const maybeRegisterEvents = (module) => {
  if (module.Commands && module.Commands.handleWorkspaceChange) {
    const value = module.Commands.handleWorkspaceChange
    const event = module.workspaceChangeEvent || workspaceChangeEvent
    if (event === workspaceChangeEvent) {
      workspaceChangeModuleNames.add(module.name)
    }
    const handleUpdate = ApplyLatestChangeLast.applyLatestChangeLast(async (...params) => {
      const instance = ViewletStates.getInstance(module.name)
      if (!instance) {
        return false
      }
      const savedState = await getSavedStateAfterWorkspaceChange(event, module.name)
      const oldState = instance.state
      const result = await InvokeViewletEvent.invokeViewletEvent(module.name, instance, value, ...params, savedState)
      if (!result) {
        return false
      }
      // The result of an outdated workspace change must not replace the state that a later one has committed.
      // Other views handle the change at the same time and can update this view, so only changed fields are replaced.
      const newState = module.commitsWorkspaceChange ? instance.state : RebaseState.rebaseState(oldState, instance.state, result)
      if (module.shouldApplyNewstate && !module.shouldApplyNewState(newState)) {
        Logger.info('[viewlet manager] return', newState)
        return false
      }
      const uid = instance.uid || instance.state.uid
      Assert.number(uid)
      const commands = render(instance.factory, instance.renderedState, newState, uid, newState.parentUid)
      instance.state = newState
      instance.renderedState = newState
      updateDynamicFocusContext(commands)
      await RendererProcess.invoke(/* Viewlet.sendMultiple */ kSendMultiple, /* commands */ commands)
      return true
    })
    GlobalEventBus.addListener(event, handleUpdate, { prepend: module.workspaceChangeEventPrepend })
  }

  if (module.Commands && module.Commands.handleWorkspaceProgress && module.workspaceProgressEvent) {
    const value = module.Commands.handleWorkspaceProgress
    const handleUpdate = async (...params) => {
      const instance = ViewletStates.getInstance(module.name)
      if (!instance) {
        return
      }
      const newState = await InvokeViewletEvent.invokeViewletEvent(module.name, instance, value, ...params)
      if (!newState) {
        return
      }
      if (module.shouldApplyNewstate && !module.shouldApplyNewState(newState)) {
        Logger.info('[viewlet manager] return', newState)
        return
      }
      const uid = instance.uid || instance.state.uid
      Assert.number(uid)
      const commands = render(instance.factory, instance.renderedState, newState, uid, newState.parentUid)
      instance.state = newState
      instance.renderedState = newState
      updateDynamicFocusContext(commands)
      await RendererProcess.invoke(/* Viewlet.sendMultiple */ kSendMultiple, /* commands */ commands)
    }
    GlobalEventBus.addListener(module.workspaceProgressEvent, handleUpdate)
  }

  // deprecated, use commands instead
  if (module.Events) {
    // TODO remove event listeners when viewlet is disposed
    for (const [key, value] of Object.entries(module.Events)) {
      const applyEvent = async (...params) => {
        const instance = ViewletStates.getInstance(module.name)
        if (!instance) {
          return false
        }
        return runWithCommandQueue(instance, key, async () => {
          const oldState = instance.state
          const result = await InvokeViewletEvent.invokeViewletEvent(module.name, instance, value, ...params)
          if (!result) {
            return false
          }
          const newState = RebaseState.rebaseState(oldState, instance.state, result)
          if (module.shouldApplyNewstate && !module.shouldApplyNewState(newState)) {
            Logger.info('[viewlet manager] return', newState)
            return false
          }
          const uid = instance.uid || instance.state.uid
          Assert.number(uid)
          const commands = render(instance.factory, instance.renderedState, newState, uid, newState.parentUid)
          instance.state = newState
          instance.renderedState = newState
          updateDynamicFocusContext(commands)
          await RendererProcess.invoke(/* Viewlet.sendMultiple */ kSendMultiple, /* commands */ commands)
          return true
        })
      }
      const handleUpdate = key === workspaceChangeEvent ? ApplyLatestChangeLast.applyLatestChangeLast(applyEvent) : applyEvent
      GlobalEventBus.addListener(key, handleUpdate)
    }
  }
}

const maybeRegisterMenuEntries = async (id, module) => {
  if (module.menus) {
    for (const menu of module.menus) {
      if (!menu.id) {
        throw new Error('missing menu id')
      }
      MenuEntriesRegistryState.register(menu.id, menu, id)
    }
  }
  if (module.getMenus) {
    const menus = await module.getMenus()
    for (const menu of menus) {
      if (!menu.id) {
        throw new Error('missing menu id')
      }
      MenuEntriesRegistryState.register(menu.id, menu, id)
    }
  }
}

const actuallyLoadModule = async (getModule, id) => {
  if (!id) {
    throw new Error(`id must be defined`)
  }
  const module = await getModule(id)
  if (!module.hasFunctionalEvents) {
    await RendererProcess.invoke(/* Viewlet.load */ kLoadModule, /* id */ id, /* hasFunctionalEvents */ module.hasFunctionalEvents)
  }
  await ViewletManagerVisitor.loadModule(id, module)
  await maybeRegisterWrappedCommands(id, module)
  maybeRegisterEvents(module)
  await maybeRegisterMenuEntries(id, module)
  return module
}

const loadModule = (getModule, id) => {
  if (!(id in state.pendingModules)) {
    state.pendingModules[id] = actuallyLoadModule(getModule, id)
  }
  return state.pendingModules[id]
}

// TODO add lots of unit tests for this

export const backgroundLoad = async ({ getModule, id, x, y, width, height, props }) => {
  const module = await loadModule(getModule, id)
  const viewletState = module.create(id, '', y, x, width, height)
  const { title, uri } = await module.backgroundLoadContent(viewletState, props)
  return {
    title,
    uri,
  }
}
/**
 *
 * @param {{getModule:()=>any, type:number, id:string, disposed:boolean }} viewlet
 * @returns
 */
const pendingLoads = new Set()

/**
 * @param {any} viewlet
 * @param {boolean} focus
 * @param {boolean} restore
 * @param {any} restoreState
 */
export const load = async (viewlet, focus = false, restore = false, restoreState = undefined) => {
  if (!trackedPendingLoadIds.has(viewlet.id)) {
    return loadTracked(viewlet, focus, restore, restoreState)
  }
  const deferred = Promise.withResolvers()
  const pending = {
    applicationId: viewlet.applicationId ?? ApplicationRegistry.getOwner(viewlet.parentUid),
    id: viewlet.id,
    ready: deferred.promise,
  }
  pendingTrackedLoads.add(pending)
  try {
    return await loadTracked(viewlet, focus, restore, restoreState)
  } finally {
    pendingTrackedLoads.delete(pending)
    deferred.resolve()
  }
}

const loadTracked = async (viewlet, focus = false, restore = false, restoreState = undefined) => {
  const applicationId = viewlet.applicationId ?? ApplicationRegistry.getOwner(viewlet.parentUid)
  if (applicationId === undefined) {
    return loadInternal(viewlet, focus, restore, restoreState)
  }
  const uid = viewlet.uid || Id.create()
  if (pendingLoads.has(uid) || ViewletStates.getByUid(uid)) {
    throw new Error(`Component uid is already in use: ${uid}`)
  }
  viewlet.uid = uid
  pendingLoads.add(uid)
  try {
    return await ApplicationRegistry.track(applicationId, () => loadInternal(viewlet, focus, restore, restoreState))
  } finally {
    pendingLoads.delete(uid)
  }
}

const loadInternal = async (viewlet, focus, restore, restoreState) => {
  // console.time(`load/${viewlet.id}`)
  // TODO
  if (
    viewlet.id === 'Terminal' ||
    viewlet.id === 'SideBar' ||
    viewlet.id === 'TitleBar' ||
    viewlet.id === 'Panel' ||
    viewlet.id === 'ActivityBar' ||
    viewlet.id === 'Main' ||
    viewlet.id === 'StatusBar'
  ) {
    viewlet.setBounds = false
  }
  if (viewlet.type !== 0) {
    Logger.info('viewlet must be empty')
    throw new Error('viewlet must be empty')
  }
  const shouldRender = viewlet.render ?? true
  let state = ViewletState.Default
  // @ts-ignore
  const viewletUid = viewlet.uid || Id.create()
  const applicationId = viewlet.applicationId ?? ApplicationRegistry.getOwner(viewlet.parentUid)
  if (applicationId !== undefined) {
    if (ViewletStates.getByUid(viewletUid)) {
      throw new Error(`Component uid is already in use: ${viewletUid}`)
    }
    ApplicationRegistry.own(applicationId, viewletUid)
  }
  let module
  let partialState
  try {
    viewlet.type = 1
    if (viewlet.disposed) {
      return
    }

    module = await loadModule(viewlet.getModule, viewlet.id)
    if (viewlet.disposed) {
      return
    }
    const parentUid = viewlet.parentUid
    state = ViewletState.ModuleLoaded
    let x = viewlet.x
    let y = viewlet.y
    let width = viewlet.width
    let height = viewlet.height
    if (module.getPosition) {
      const position = module.getPosition()
      x = position.x
      y = position.y
      width = position.width
      height = position.height
    }

    const initialViewletState = module.create(viewletUid, viewlet.uri, x, y, width, height, viewlet.args, parentUid)
    partialState = initialViewletState
    if (applicationId !== undefined) {
      initialViewletState.applicationId = applicationId
    }

    let viewletState = initialViewletState
    viewletState.uid ||= viewletUid
    const oldVersion = viewletState.version === undefined ? undefined : ++viewletState.version
    let instanceSavedState
    if (restore) {
      const storageKey = module.getStorageKey?.(viewletState) ?? viewlet.id
      instanceSavedState = await SaveState.getSavedViewletState(storageKey, applicationId)
      if (instanceSavedState === undefined) {
        const legacyStorageKey = module.getLegacyStorageKey?.(viewletState)
        if (legacyStorageKey !== undefined) {
          instanceSavedState = await SaveState.getSavedViewletState(legacyStorageKey, applicationId)
        }
      }
    } else if (restoreState) {
      instanceSavedState = restoreState
    }
    const args = viewlet.args || []
    let newState = await module.loadContent(viewletState, instanceSavedState, ...args)

    const commands = []

    let eventListeners = []
    if (module.renderEventListeners) {
      eventListeners = await module.renderEventListeners(newState)
      if (eventListeners.length > 0) {
        await EventListenerSets.register(eventListeners)
      }
    }
    if ((viewlet.visible === undefined || viewlet.visible === true) && module.show) {
      await module.show(newState)
    }
    const extraCommands = []
    const moduleId = viewlet.moduleId || viewlet.id || ''

    if (viewlet.id === ViewletModuleId.Layout) {
      ViewletStates.set(viewletUid, {
        actionsUid: viewlet.actionsUid,
        state: newState,
        renderedState: viewletState,
        factory: module,
        moduleId,
      })
    }

    if (module.getKeyBindings) {
      const keyBindings = await module.getKeyBindings(viewletUid)
      KeyBindingsState.addKeyBindings(moduleId, keyBindings)
    }
    if (module.Commands && module.Commands.getMouseActions) {
      const mouseActions = await module.Commands.getMouseActions(viewletUid)
      MouseActions.add(viewletUid, mouseActions)
    }

    if (module.getChildren) {
      const children = module.getChildren(newState)
      for (const child of children) {
        const childUid = child.uid || Id.create()
        const childId = child.id
        const childViewlet = {
          x: child.x,
          y: child.y,
          width: child.width,
          height: child.height,
          uid: childUid,
          id: childId,
          getModule: viewlet.getModule,
          type: 0,
          show: false,
          append: true,
          focus: false,
          parentId: viewletUid,
          parentUid: viewletUid,
          setBounds: child.setBounds,
        }
        const childCommands = await load(childViewlet, false, true, undefined)
        // @ts-ignore
        extraCommands.push(...childCommands)
      }
    }
    if (focus && module.focus) {
      newState = await module.focus(newState)
    }
    if (viewletState.version !== oldVersion) {
      newState = viewletState
      Logger.info('version mismatch')
      // TODO not sure if Object.assign is a good idea
      // Object.assign(viewletState, newState)
    }
    if (viewlet.disposed) {
      return
    }
    await ViewletManagerVisitor.loadInstance(viewlet.id, module)
    state = ViewletState.ContentLoaded
    if (viewlet.show === false) {
    } else if (!module?.hasFunctionalEvents) {
      await RendererProcess.invoke(/* Viewlet.loadModule */ kLoadModule, /* id */ viewlet.id)
    }
    if (viewlet.disposed) {
      // TODO unload the module from renderer process
      return
    }
    // TODO race condition: viewlet state may have been updated again in the mean time
    state = ViewletState.RendererProcessViewletLoaded

    if (viewlet.id === ViewletModuleId.Layout) {
      newState = ViewletStates.getState(viewletUid)
    }

    const instance = {
      actionsUid: viewlet.actionsUid,
      ownsActionsRoot: viewlet.ownsActionsRoot === true,
      deferLoadContentLater: viewlet.deferLoadContentLater === true,
      cssLoaded: true,
      state: newState,
      renderedState: viewletState,
      factory: module,
      moduleId,
    }
    ViewletStates.set(viewletUid, instance)
    const pendingResize = ViewletStates.takePendingResize(viewletUid)
    const resizeFn = module.Commands?.resize || module.resize
    if (pendingResize && resizeFn) {
      if (module.hasFunctionalResize) {
        const resizedState = await resizeFn(instance.state, pendingResize)
        instance.state = resizedState
        if (module.resizeEffect) {
          await module.resizeEffect(resizedState)
        }
      } else {
        const result = await resizeFn(instance.state, pendingResize)
        instance.state = result.newState
        extraCommands.push(...result.commands)
      }
      newState = instance.state
    }
    if (viewlet.id === ViewletModuleId.Layout && applicationId === undefined) {
      ViewletStates.set(ViewletModuleId.Layout, instance)
    }
    if (applicationId === undefined || focus) {
      ViewletStates.setFocusedInstanceByType(viewletUid, moduleId)
    }
    if (newState.badgeCount) {
      await Command.execute('Layout.handleBadgeCountChange')
    }
    if (eventListeners.length > 0) {
      const preferences = applicationId === undefined ? Preferences.getAll() : ApplicationPreferences.getAll(applicationId)
      commands.push(EventListenerSets.getSetCommand(viewletUid, eventListeners, GetScrollSpeed.getScrollSpeed(preferences)))
    }
    if (module.hasFunctionalRootRender) {
      if (module.hasDirectRender) {
        commands.push([kCreateFunctionalRoot, viewlet.id, viewletUid, module.hasFunctionalEvents, module.Commands.__directEventRpcId])
      } else {
        commands.push([kCreateFunctionalRoot, viewlet.id, viewletUid, module.hasFunctionalEvents])
      }
    } else {
      commands.push([kCreate, viewlet.id, viewletUid])
    }
    if (viewletState !== newState && module.contentLoaded) {
      const additionalExtraCommands = await module.contentLoaded(newState)
      Assert.array(additionalExtraCommands)
      commands.push(...additionalExtraCommands)
    }

    const instanceNow = ViewletStates.getInstance(viewletUid)
    viewletState = instanceNow.renderedState
    if (module.hasFunctionalRender && shouldRender) {
      const renderCommands = LayoutWidgets.reconcile(getRenderCommands(module, viewletState, newState, viewletUid, parentUid, eventListeners))
      ViewletStates.setRenderedState(viewletUid, newState)
      commands.push(...renderCommands)
      if (viewlet.show === false) {
        const allCommands = [
          ...commands,
          ...extraCommands,
          // ['Viewlet.show', viewlet.id],
        ]
        // if (viewlet.setBounds !== false) {
        //   allCommands.splice(1, 0, [kSetBounds, viewletUid, x, y, width, height])
        // }
        if (module.contentLoadedEffects) {
          module.contentLoadedEffects(newState)
        }
        if (viewlet.append) {
          const parentUid = viewlet.parentUid
          Assert.number(parentUid)
          allCommands.push([kAppend, parentUid, viewletUid])
        }

        // TODO avoid side effect here
        // instead, let component send commands to renderer process and renderer worker
        // so that those commands are not mixed together
        const finalCommands = applicationId !== undefined && !focus ? FilterFocusCommands.filterFocusCommands(allCommands) : allCommands
        updateDynamicFocusContext(finalCommands)
        return finalCommands
      }
      commands.push(...extraCommands)
      const finalCommands = applicationId !== undefined && !focus ? FilterFocusCommands.filterFocusCommands(commands) : commands
      updateDynamicFocusContext(finalCommands)
      await RendererProcess.invoke(/* Viewlet.sendMultiple */ kSendMultiple, /* commands */ finalCommands)
      runLoadContentLaterForCreatedViewlets(commands)
    } else if (!module.hasFunctionalEvents && shouldRender) {
      const allCommands = [
        ...commands,
        ...extraCommands,
        // ['Viewlet.show', viewlet.id],
      ]
      if (viewlet.append) {
        const parentUid = viewlet.parentUid
        allCommands.push([kCreate, viewlet.id, viewletUid])
        allCommands.push([kAppend, parentUid, viewletUid])
      }
      if (module.contentLoadedEffects) {
        await module.contentLoadedEffects(newState)
      }
      return allCommands
    }

    if (viewlet.disposed) {
      // TODO unload the module from renderer process
      return
    }
    state = ViewletState.ContentRendered
    if (viewlet.parentUid && viewlet.show !== false) {
      await RendererProcess.invoke(/* Viewlet.append */ kAppendViewlet, /* parentUid */ viewlet.parentUid, /* id */ viewletUid, /* focus */ focus)
    }
    state = ViewletState.Appended

    if (viewlet.disposed) {
      // TODO unload the module from renderer process
      return
    }

    return commands
  } catch (error) {
    if (applicationId !== undefined) {
      if (!ViewletStates.getByUid(viewletUid)) {
        try {
          if (partialState && module?.dispose) {
            await module.dispose(partialState)
          }
        } finally {
          ApplicationRegistry.release(viewletUid)
        }
      }
      throw error
    }
    if (error && error instanceof CancelationError) {
      return
    }
    viewlet.type = 4
    const prettyError = await PrettyError.prepare(error)
    await PrettyError.print(prettyError)
    try {
      if (module && module.handleError) {
        await module.handleError(error)
        return []
      }
      const commands = []
      if (state < ViewletState.RendererProcessViewletLoaded && !module?.hasFunctionalEvents) {
        await RendererProcess.invoke(/* Viewlet.loadModule */ kLoadModule, /* id */ viewlet.id)
      }
      const parentUid = viewlet.parentUid
      await RendererProcess.invoke(kLoadModule, ViewletModuleId.Error)
      commands.push([kCreate, ViewletModuleId.Error, viewletUid])
      // @ts-ignore
      if (viewlet.setBounds !== false) {
        commands.push([kSetBounds, viewletUid, viewlet.x, viewlet.y, viewlet.width, viewlet.height])
      }
      const message = GetViewletErrorMessage.getViewletErrorMessage(prettyError)
      if (module && module.customErrorRenderer) {
        const errorModule = await loadModule(viewlet.getModule, module.customErrorRenderer)
        const dom = await errorModule.render(error, message)
        await RendererProcess.invoke(kLoadModule, module.customErrorRenderer)
        commands.push([kCreate, module.customErrorRenderer, viewletUid])
        commands.push(['Viewlet.setDom2', viewletUid, dom])
        if (viewlet.append) {
          commands.push([kAppend, parentUid, viewletUid])
        }
        // TODO
        // const errorCommands=
      } else {
        if (Array.isArray(prettyError?.syntaxHighlightedCodeFrame) && prettyError.syntaxHighlightedCodeFrame.length > 0) {
          const dom = GetViewletErrorVirtualDom.getViewletErrorVirtualDom(prettyError)
          commands.push(['Viewlet.setDom2', viewletUid, dom])
        } else {
          commands.push(['Viewlet.send', /* id */ viewletUid, 'setMessage', message])
        }
        // @ts-ignore
        if (viewlet.append) {
          commands.push([kAppend, parentUid, viewletUid])
        }
      }

      return commands
    } catch (error) {
      console.error(error)
      return []
      // this is really bad
      // probably can only show an alert at this point
    }
  }
  // console.timeEnd(`load/${viewlet.id}`)
}

export const dispose = async (id) => {
  state[id].disposed = true
  delete Viewlet.state.instances[id]
  delete state[id]
  await RendererProcess.invoke(/* Viewlet.dispose */ kDispose, /* id */ id)
}

export const mutate = async (id, fn) => {
  // TODO handle race conditions here
  const viewletState = state[id]
  await fn(state)
}

export const render = (module, oldState, newState, uid = newState.uid || module.name, parentUid = newState.parentUid) => {
  const actionsUid = ViewletStates.getInstance(uid)?.actionsUid
  const commands = getRenderCommands(module, oldState, newState, uid, parentUid, undefined, actionsUid)
  return LayoutWidgets.reconcile(commands)
}

export const renderActions = (module, oldState, newState, uid = newState.uid || module.name) => {
  return getRenderActionCommands(module, oldState, newState, uid)
}

export const renderTitle = (module, oldState, newState, uid = newState.uid || module.name) => {
  return getRenderTitleCommands(module, oldState, newState, uid)
}
