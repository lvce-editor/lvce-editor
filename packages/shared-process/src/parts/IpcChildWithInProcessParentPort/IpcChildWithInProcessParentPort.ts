import { IpcChildWithElectronUtilityProcess } from '@lvce-editor/ipc'

// Used when the shared process runs inside the main process
// (experimental memory optimized build). The parent port is an
// in-process replacement for `process.parentPort` of a utility process.

export const listen = ({ parentPort }: { parentPort: any }): any => {
  if (!parentPort) {
    throw new Error('parent port must be defined')
  }
  return parentPort
}

export const signal = (parentPort: any): void => {
  parentPort.postMessage('ready')
}

export const wrap = (parentPort: any): any => {
  return IpcChildWithElectronUtilityProcess.wrap(parentPort)
}
