import * as Command from '../Command/Command.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

// Global side bar commands. While the side bar is loaded, its worker viewlet registers
// instance-bound versions of these commands that take precedence.
export const name = 'SideBar'

const openViewlet = async (moduleId, focus = false, args) => {
  await Command.execute('Layout.openSideBarViewlet', moduleId, focus, args)
}

const focus = async () => {
  const instance = ViewletStates.getInstance(ViewletModuleId.SideBar)
  if (!instance) {
    return
  }
  const Viewlet = await import('../Viewlet/Viewlet.js')
  await Viewlet.executeViewletCommand(instance.state.uid, 'focus')
}

export const Commands = {
  focus,
  open: openViewlet,
  openViewlet,
  show: openViewlet,
}
