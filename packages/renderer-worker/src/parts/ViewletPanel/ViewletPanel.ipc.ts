import * as Command from '../Command/Command.js'
import { createWorkerViewlet } from '../CreateWorkerViewlet/CreateWorkerViewlet.js'

export const contentLoadedEffects = async (): Promise<void> => {
  await Command.execute('Layout.refreshProblemsSummary')
}

export const {
  Commands,
  create,
  Css,
  dispose,
  Events,
  getCommands,
  getComponentState,
  getKeyBindings,
  getMenus,
  hasDirectRender,
  hasFunctionalEvents,
  hasFunctionalRender,
  hasFunctionalResize,
  hasFunctionalRootRender,
  hotReload,
  loadContent,
  menus,
  name,
  render,
  renderEventListeners,
  resize,
  saveState,
  setComponentState,
  Variables,
  workspaceChangeEvent,
} = createWorkerViewlet({ workerId: 'panel' })
