import { getLayoutVirtualDom } from '../GetLayoutVirtualDom/GetLayoutVirtualDom.ts'
import type { LayoutState } from './LayoutState.ts'

export const renderDom = (oldState: LayoutState, newState: LayoutState) => {
  const dom = getLayoutVirtualDom(newState)
  // Reapplying the same workbench DOM detaches mounted viewlets and resets their scroll positions.
  if (!oldState.initial && JSON.stringify(getLayoutVirtualDom(oldState)) === JSON.stringify(dom)) {
    return []
  }
  // Only the commands that were sent tell what is shown, so IncrementalLayoutRender turns this into patches when sending it.
  const commands: any[] = [['Viewlet.setDom2', newState.uid, dom]]
  // TODO ensure focus commands are last in the commands array
  return commands
}
