import * as Command from '../Command/Command.ts'
import * as HandleDisconnect from '../HandleDisconnect/HandleDisconnect.ts'
import * as HandleUncaughtExceptionMonitor from '../HandleUncaughtExceptionMonitor/HandleUncaughtExceptionMonitor.ts'
import * as ParentIpc from '../MainProcess/MainProcess.ts'
import * as Module from '../Module/Module.ts'
import * as Process from '../Process/Process.ts'
import * as ProcessListeners from '../ProcessListeners/ProcessListeners.ts'
import * as Signal from '../Signal/Signal.ts'

export interface InProcessOptions {
  readonly argv: readonly string[]
  readonly parentPort: any
}

/**
 * @param inProcess Set when the experimental memory optimized build runs the
 * shared process inside the main process. The main process then keeps its
 * own process level listeners.
 */
export const main = async (inProcess?: InProcessOptions): Promise<any> => {
  Error.stackTraceLimit = 999
  Command.setLoad(Module.load)
  if (inProcess) {
    Process.setArgv(inProcess.argv)
    await ParentIpc.listen(inProcess.parentPort)
    return
  }
  process.on('disconnect', HandleDisconnect.handleDisconnect)
  process.on(Signal.SIGTERM, ProcessListeners.handleSigTerm)
  process.on('uncaughtException', HandleUncaughtExceptionMonitor.handleUncaughtException)
  process.on('unhandledRejection', HandleUncaughtExceptionMonitor.handleUnhandledRejection)
  await ParentIpc.listen()
}
