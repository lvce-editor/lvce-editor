// Experimental memory optimized build (`--memory-optimized`): V8 flags which
// favor memory size over execution speed. They apply to the main process
// (including worker threads created afterwards) and are passed to renderer
// processes. Chromium switches which favor memory over rendering speed are
// added as well.

export const jsFlags: readonly string[] = [
  '--optimize-for-size',
  // Shrink heaps soon after activity stops instead of after 30 seconds.
  '--gc-memory-reducer-start-delay-ms=1000',
]

// Without hardware acceleration the GPU process only composites in software
// and does not load the GPU drivers, which saves about 30 MiB.
const switches: readonly string[] = ['disable-gpu']

const whitespaceRegex = /\s+/

const getFlagName = (flag: string): string => {
  const index = flag.indexOf('=')
  return index === -1 ? flag : flag.slice(0, index)
}

/**
 * Adds the memory optimized flags to existing flags. Flags which are already
 * set, e.g. on the command line, keep their value.
 */
export const getJsFlags = (existing: string): string => {
  const flags = existing.split(whitespaceRegex).filter(Boolean)
  const names = new Set(flags.map(getFlagName))
  for (const flag of jsFlags) {
    if (!names.has(getFlagName(flag))) {
      flags.push(flag)
    }
  }
  return flags.join(' ')
}

export interface CommandLine {
  readonly appendSwitch: (name: string, value?: string) => void
  readonly getSwitchValue: (name: string) => string
}

export const apply = ({ commandLine, setFlagsFromString }: { commandLine: CommandLine; setFlagsFromString: (flags: string) => void }): void => {
  const value = getJsFlags(commandLine.getSwitchValue('js-flags'))
  // Electron reads `--js-flags` for the main process only at startup.
  setFlagsFromString(value)
  commandLine.appendSwitch('js-flags', value)
  for (const name of switches) {
    commandLine.appendSwitch(name)
  }
}
