import * as Assert from '../Assert/Assert.ts'
import * as ElectronWebContentsView from '../ElectronWebContentsView/ElectronWebContentsView.js'
import * as EmbedsWorker from '../EmbedsWorker/EmbedsWorker.js'

// The embeds worker releases the reference when the extension closes its port.
export const sendMessagePortToEmbedsWorker = async (port) => {
  Assert.object(port)
  ElectronWebContentsView.adoptWebContentsView()
  try {
    await EmbedsWorker.invokeAndTransfer('HandleExtensionMessagePort.handleExtensionMessagePort', port)
  } catch (error) {
    await ElectronWebContentsView.releaseWebContentsView()
    throw error
  }
}
