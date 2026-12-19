import * as ElectronRebuild from '@electron/rebuild'
import { VError } from '@lvce-editor/verror'
import * as Process from '../Process/Process.ts'

const DEFAULT_MAX_ATTEMPTS = 3
const DEFAULT_RETRY_DELAY_MS = 2000

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export interface RebuildOptions {
  readonly maxAttempts?: number
  readonly retryDelayMs?: number
  readonly rebuildFn?: (options: { buildPath: string; electronVersion: string; arch: string; force: boolean }) => Promise<unknown>
  readonly log?: (message: string) => void
}

/**
 * Rebuilds native dependencies for Electron. Transient failures (for example a
 * node-gyp header download timing out) are retried up to `maxAttempts` times with
 * a growing delay. After the final failed attempt the error is thrown, or only
 * logged when `--force` is passed.
 */
export const rebuild = async ({ electronVersion, buildPath, arch }, options: RebuildOptions = {}): Promise<void> => {
  const {
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    rebuildFn = ElectronRebuild.rebuild,
    log = console.log,
  } = options
  console.log({ electronVersion, buildPath, arch })
  let lastError
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await rebuildFn({
        buildPath,
        electronVersion,
        arch,
        force: true,
      })
      return
    } catch (error) {
      lastError = error
      if (attempt < maxAttempts) {
        log(`Failed to rebuild native dependencies in ${buildPath} (attempt ${attempt}/${maxAttempts}), retrying...`)
        await wait(retryDelayMs * attempt)
      }
    }
  }
  if (Process.argv.includes('--force')) {
    console.error(`Failed to rebuild native dependencies in ${buildPath}: ${lastError}`)
  } else {
    throw new VError(lastError, `Failed to rebuild native dependencies in ${buildPath}`)
  }
}
