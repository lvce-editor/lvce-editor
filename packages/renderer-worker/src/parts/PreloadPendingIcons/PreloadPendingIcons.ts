import * as RendererProcess from '../RendererProcess/RendererProcess.js'

// Icons that are still missing after this time are shown once they are loaded.
const maximumWait = 500

// Mask images start loading when the elements that use them are added, so every icon would
// appear on its own. Loading them first shows them together with the rest of the view.
export const preloadPendingIcons = async (uid: number): Promise<void> => {
  try {
    await RendererProcess.invokeUnordered('Viewlet.preloadPendingIcons', uid, maximumWait)
  } catch (error) {
    console.warn('Failed to preload icons', error)
  }
}
