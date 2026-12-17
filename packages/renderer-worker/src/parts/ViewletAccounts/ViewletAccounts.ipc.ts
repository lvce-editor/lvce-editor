import { createWorkerViewlet } from '../CreateWorkerViewlet/CreateWorkerViewlet.js'

export const {
  Commands,
  create,
  Css,
  dispose,
  Events,
  getCommands,
  getKeyBindings,
  getTitle,
  hasDirectRender,
  hasFunctionalEvents,
  hasFunctionalRender,
  hasFunctionalResize,
  hasFunctionalRootRender,
  hotReload,
  loadContent,
  name,
  render,
  renderEventListeners,
  renderTitle,
  Variables,
} = createWorkerViewlet({ workerId: 'accountsView' })
