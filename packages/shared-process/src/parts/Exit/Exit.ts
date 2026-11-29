import * as ParentIpc from '../MainProcess/MainProcess.ts'
import * as Process from '../Process/Process.ts'

export const exit = (code?: number): any => {
  if (code === undefined) {
    return ParentIpc.invoke('Exit.exit')
  }
  // The main process forwards the shared process's exit status to the CLI.
  return Process.exit(code)
}
