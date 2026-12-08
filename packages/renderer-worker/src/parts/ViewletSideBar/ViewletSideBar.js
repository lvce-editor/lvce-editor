import * as AreEventListenersEqual from '../AreEventListenersEqual/AreEventListenersEqual.ts'
import * as Character from '../Character/Character.js'
import * as Command from '../Command/Command.js'
import * as GetExtensionViews from '../GetExtensionViews/GetExtensionViews.ts'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as SaveState from '../SaveState/SaveState.js'
import * as Viewlet from '../Viewlet/Viewlet.js'
import * as ViewletManager from '../ViewletManager/ViewletManager.js'
import * as ViewletModule from '../ViewletModule/ViewletModule.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletModuleMap from '../ViewletModuleMap/ViewletModuleMap.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'
import * as Id from '../Id/Id.js'

const defaultTitleAreaHeight = 35

export const create = (id, uri, x, y, width, height) => {
  return {
    uid: id,
    currentExtensionId: '',
    currentViewletId: '',
    currentViewletRequestId: 0,
    x,
    y,
    width,
    height,
    titleAreaHeight: defaultTitleAreaHeight,
    actions: [],
    actionsEventListeners: [],
    title: Character.EmptyString,
    childUid: -1,
    actionsUid: -1,
  }
}

export const getComponentState = (state) => state

export const setComponentState = (currentState, componentState) => {
  if (!componentState || typeof componentState !== 'object' || Array.isArray(componentState)) {
    throw new TypeError('SideBar state must be an object')
  }
  if (componentState.uid !== currentState.uid) {
    throw new Error(`SideBar state uid must remain ${currentState.uid}`)
  }
  return {
    ...currentState,
    title: componentState.title,
  }
}

// export const saveState = (state) => {
//   const { currentViewletId } = state
//   return {
//     currentViewletId,
//   }
// }

// export const saveChildState = (state) => {
//   const { currentViewletId } = state
//   return [currentViewletId]
// }

// const getSavedViewletId = (savedState) => {
//   if (savedState && savedState.currentViewletId) {
//     return savedState.currentViewletId
//   }
//   return ViewletModuleId.Explorer
// }

export const loadContent = async (state, savedState, targetViewletId, fileReferenceUri) => {
  if (fileReferenceUri !== undefined) {
    return handleSideBarViewletChange(state, ViewletModuleId.References, false, fileReferenceUri)
  }
  // TODO get it from layout state
  const restore = savedState?.restore !== false
  let savedViewletId = restore ? targetViewletId || (await Command.execute('Layout.getActiveSideBarView')) : ViewletModuleId.Explorer
  if (!savedViewletId) {
    savedViewletId = ViewletModuleId.Explorer
  }
  // const savedViewletId = getSavedViewletId(savedState)
  return handleSideBarViewletChange(state, savedViewletId, restore)
}

// export const contentLoaded = async (state, savedState) => {
//   const commands = []
//   return commands
// }

// export const loadContentEffects = () => {
//   LifeCycle.once(LifeCycle.PHASE_TWELVE, hydrateLazy)
//   GlobalEventBus.addListener('Layout.hideSideBar', handleSideBarClose)
// }

/**
 *
 * @param {*} dimensions
 * @param {number} titleAreaHeight
 * @returns
 */
const getContentDimensions = (dimensions, titleAreaHeight) => {
  return {
    x: dimensions.x,
    y: dimensions.y + titleAreaHeight,
    width: dimensions.width,
    height: dimensions.height - titleAreaHeight,
  }
}

const getChildModuleId = (moduleId) => {
  if (moduleId in ViewletModuleMap.map) {
    return moduleId
  }
  if (!moduleId.includes('.')) {
    return moduleId
  }
  return ViewletModuleId.ExtensionView
}

const getExtensionViewMetadata = async (moduleId, applicationId) => {
  const view = await GetExtensionViews.getExtensionView(moduleId, applicationId)
  return {
    extensionId: view?.extensionId || '',
    titleAreaHeight: view?.showSideBarHeader === false ? 0 : defaultTitleAreaHeight,
  }
}

// TODO
// export const getChildren = (state) => {
//   const { titleAreaHeight, currentViewletId } = state
//   return [
//     {
//       id: currentViewletId,
//       ...getContentDimensions(state, titleAreaHeight),
//       setBounds: false,
//     },
//   ]
// }

export const handleSideBarViewletChange = async (state, moduleId, restore = true, fileReferenceUri) => {
  if (typeof moduleId !== 'string') {
    moduleId = ViewletModuleId.Explorer
  }
  if (!moduleId) {
    // const currentViewletState = ViewletStates.getState(state.currentViewletId)
    // const currentViewletUid = currentViewletState.uid
    // const commands = []
    // commands.unshift(...Viewlet.disposeFunctional(currentViewletUid))

    // TODO return commands in a functional way
    // await RendererProcess.invoke('Viewlet.sendMultiple', commands)
    return state
  }
  // TODO set it in layout
  const { childUid: currentChildUid, currentViewletId } = state
  const requestId = state.currentViewletRequestId + 1
  const savePromise = restore && currentChildUid !== -1 ? SaveState.saveViewletStateWithStorageId(currentChildUid, currentViewletId) : undefined
  state.currentViewletRequestId = requestId
  state.currentViewletId = moduleId

  const uid = state.uid

  const childModuleId = getChildModuleId(moduleId)
  const extensionViewMetadata =
    childModuleId === ViewletModuleId.ExtensionView
      ? await getExtensionViewMetadata(moduleId, state.applicationId)
      : {
          extensionId: '',
          titleAreaHeight: defaultTitleAreaHeight,
        }
  const { extensionId, titleAreaHeight } = extensionViewMetadata
  if (state.currentViewletRequestId !== requestId || state.currentViewletId !== moduleId) {
    await savePromise
    return state
  }
  const childDimensions = getContentDimensions(state, titleAreaHeight)
  const childUid = Id.create()

  const commands = await ViewletManager.load(
    {
      getModule: ViewletModule.load,
      id: childModuleId,
      type: 0,
      // @ts-ignore
      uri: moduleId,
      show: false,
      focus: false,
      setBounds: false,
      x: childDimensions.x,
      y: childDimensions.y,
      width: childDimensions.width,
      height: childDimensions.height,
      parentUid: uid,
      append: false,
      args: fileReferenceUri === undefined ? [] : [fileReferenceUri],
      uid: childUid,
      shouldRenderEvents: false,
    },
    false,
    restore,
    restore ? undefined : { restore: false },
  )
  if (state.currentViewletRequestId !== requestId || state.currentViewletId !== moduleId) {
    const disposeCommands = Viewlet.disposeFunctional(childUid)
    if (disposeCommands.length > 0) {
      await RendererProcess.invoke('Viewlet.sendMultiple', disposeCommands)
    }
    await savePromise
    return state
  }
  let actionsDom = []
  let actionsEventListeners = []
  let actionsUid = -1
  let title = Character.EmptyString
  if (commands) {
    if (currentChildUid !== -1) {
      commands.unshift(...Viewlet.disposeFunctional(currentChildUid))
    }
    const actionsDomIndex = commands.findIndex((command) => command[2] === 'setActionsDom')
    if (actionsDomIndex >= 0) {
      const nextActionsDom = commands[actionsDomIndex][3]
      actionsDom = Array.isArray(nextActionsDom) ? nextActionsDom : []
      commands.splice(actionsDomIndex, 1)
    }
    const titleIndex = commands.findIndex((command) => command[2] === 'setTitle')
    title = titleIndex === -1 ? Character.EmptyString : commands[titleIndex][3]
    if (titleIndex !== -1) {
      commands.splice(titleIndex, 1)
    }
    if (!title && childModuleId === ViewletModuleId.ExtensionView) {
      const childInstance = ViewletStates.getInstance(childUid)
      title = childInstance?.state?.title || Character.EmptyString
    }
    const eventsIndex = commands.findIndex((command) => command[0] === 'Viewlet.registerEventListeners')
    actionsEventListeners = eventsIndex >= 0 ? commands[eventsIndex][2] : []
    if (titleAreaHeight > 0 && actionsDom.length > 0) {
      actionsUid = Id.create()
      commands.push(['Viewlet.createFunctionalRoot', moduleId, actionsUid, true])
      if (actionsEventListeners.length > 0) {
        commands.push(['Viewlet.registerEventListeners', actionsUid, actionsEventListeners])
      }
      commands.push(['Viewlet.setDom2', actionsUid, actionsDom], ['Viewlet.setUid', actionsUid, childUid])
    }
    if (state.currentViewletRequestId !== requestId || state.currentViewletId !== moduleId) {
      const disposeCommands = Viewlet.disposeFunctional(childUid)
      if (disposeCommands.length > 0) {
        await RendererProcess.invoke('Viewlet.sendMultiple', disposeCommands)
      }
      await savePromise
      return state
    }
    await RendererProcess.invoke('Viewlet.sendMultiple', commands)
    ViewletManager.runLoadContentLater(childUid)
  }

  // TODO race condition (check if disposed after created)

  await savePromise
  return {
    ...state,
    currentExtensionId: extensionId,
    currentViewletRequestId: requestId,
    currentViewletId: moduleId,
    childUid,
    actionsEventListeners,
    actionsUid,
    titleAreaHeight,
    title,
  }
}

export const setActionsDom = (state, actionsDom, childUid, eventListeners = state.actionsEventListeners) => {
  if (state.childUid !== childUid || state.titleAreaHeight === 0) {
    return {
      commands: [],
      handled: false,
      renderParent: false,
      statePatch: {},
    }
  }
  if (state.actionsUid !== -1) {
    // The listeners stored in state were registered when this actions root was created
    // (every root gets a fresh uid), so only re-register when they actually changed.
    const listenersChanged = !AreEventListenersEqual.areEventListenersEqual(state.actionsEventListeners, eventListeners)
    const commands = []
    if (listenersChanged) {
      commands.push(['Viewlet.registerEventListeners', state.actionsUid, eventListeners])
    }
    commands.push(['Viewlet.setDom2', state.actionsUid, actionsDom])
    return {
      commands,
      handled: true,
      renderParent: false,
      statePatch: listenersChanged
        ? {
            actionsEventListeners: eventListeners,
          }
        : {},
    }
  }
  if (actionsDom.length === 0) {
    return {
      commands: [],
      handled: true,
      renderParent: false,
      statePatch: {
        actionsEventListeners: eventListeners,
      },
    }
  }
  const actionsUid = Id.create()
  const commands = [['Viewlet.createFunctionalRoot', state.currentViewletId, actionsUid, true]]
  if (eventListeners.length > 0) {
    commands.push(['Viewlet.registerEventListeners', actionsUid, eventListeners])
  }
  commands.push(['Viewlet.setDom2', actionsUid, actionsDom], ['Viewlet.setUid', actionsUid, childUid])
  return {
    commands,
    handled: true,
    renderParent: false,
    statePatch: {
      actionsEventListeners: eventListeners,
      actionsUid,
    },
  }
}

export const setTitle = (state, title) => {
  return {
    ...state,
    title,
  }
}

// TODO no default parameter -> monomorphism
export const openViewlet = async (state, moduleId, focus = false, args) => {
  // Forward focus so Find All References reloads an already open References view.
  await Command.execute('Layout.openSideBarViewlet', moduleId, focus, args)

  return state
}

export const dispose = (state) => {
  // state.currentViewletId = undefined
}

export const getOwnedViewletIds = (state) => {
  return state.childUid === -1 ? [] : [state.childUid]
}

export const openDefaultViewlet = async (state) => {
  await openViewlet(state, 'Explorer')
}

export const close = (state) => {
  if (state.currentViewletId) {
    Viewlet.dispose(state.currentViewletId)
  }
  state.currentViewletId = undefined
  // RendererProcess.send([/* sideBarHide */ 5552, /* id */ id])
}

export const resize = async (state, dimensions) => {
  const { titleAreaHeight } = state
  const childDimensions = getContentDimensions(dimensions, titleAreaHeight)
  const currentViewletInstance = ViewletStates.getByUid(state.childUid)
  const newState = {
    ...state,
    ...dimensions,
  }
  if (!currentViewletInstance) {
    return {
      newState,
      commands: [],
    }
  }
  const currentViewletUid = currentViewletInstance.state.uid
  const commands = await Viewlet.resize(currentViewletUid, childDimensions)
  return {
    newState,
    commands,
  }
}

export const focus = async (state) => {
  const { currentViewletId } = state
  const currentViewlet = ViewletStates.getByUid(state.childUid)
  if (!currentViewlet) {
    return state
  }
  if (state.applicationId === undefined) {
    await Command.execute(`${currentViewletId}.focus`)
  } else {
    await ViewletManager.executeForApplication(state.applicationId, `${currentViewletId}.focus`)
  }
  // if (!currentViewlet.factory.focus) {
  //   throw new Error(`missing focus function for ${currentViewletId}`)
  // }
  // const newState = currentViewlet.factory.focus(currentViewlet.state)
  // const commands = ViewletManager.render(
  //   currentViewlet.factory,
  //   currentViewlet.state,
  //   newState
  // )
  // currentViewlet.state = newState
  return state
}

export * from '../HandleClickAction/HandleClickAction.js'

export const handleUpdateStateChange = (state) => {
  return state
}
