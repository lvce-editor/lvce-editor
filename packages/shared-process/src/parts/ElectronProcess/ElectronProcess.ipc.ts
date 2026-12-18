import * as PromptSessionLog from '../PromptSessionLog/PromptSessionLog.ts'
import * as ElectronProcess from './ElectronProcess.ts'

export const name = 'ElectronProcess'

export const Commands = {
  appendPromptSessionLog: PromptSessionLog.append,
  closePromptSessionLog: PromptSessionLog.close,
  getArgv: ElectronProcess.getArgv,
  getChromeVersion: ElectronProcess.getChromeVersion,
  getElectronVersion: ElectronProcess.getElectronVersion,
  startPromptSessionLog: PromptSessionLog.start,
  writeStderr: ElectronProcess.writeStderr,
  writeStdout: ElectronProcess.writeStdout,
}
