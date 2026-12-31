// Builds the text typed into an interactive shell to run one command. The shell is started first and the
// command is written to it, so the command runs inside a normal prompt and the prompt is still there after it exits.

type ShellKind = 'cmd' | 'posix' | 'powershell'

const shellPathSeparator = /[/\\]/
const executableExtension = /\.exe$/
const powerShellQuote = /['\u{2018}\u{2019}\u{201A}\u{201B}]/gu
const lineBreak = /[\r\n]/

const getShellKind = (shell: string): ShellKind => {
  const name = (shell.split(shellPathSeparator).pop() ?? '').toLowerCase().replace(executableExtension, '')
  if (name === 'pwsh' || name === 'powershell') {
    return 'powershell'
  }
  if (name === 'cmd') {
    return 'cmd'
  }
  return 'posix'
}

// Single quotes keep $, ;, spaces and backticks literal. An embedded quote closes the string, adds an escaped quote and reopens it.
const quotePosix = (value: string): string => "'" + value.replaceAll("'", "'\\''") + "'"

// PowerShell treats the typographic single quotes as quote characters too, so each one is doubled like the ASCII quote.
const quotePowerShell = (value: string): string => "'" + value.replaceAll(powerShellQuote, '$&$&') + "'"

// Double quotes keep spaces, &, | and ; literal in cmd. Percent expansion still applies to %VAR%, which cmd does not allow to be disabled on the command line.
const quoteCmd = (value: string): string => '"' + value.replaceAll('"', '""') + '"'

export const createCommandLine = (shell: string, command: string, args: readonly string[]): string => {
  const values = [command, ...args]
  for (const value of values) {
    if (lineBreak.test(value)) {
      throw new Error('A terminal command cannot contain line breaks.')
    }
  }
  const kind = getShellKind(shell)
  if (kind === 'powershell') {
    return `& ${values.map(quotePowerShell).join(' ')}\r`
  }
  const quote = kind === 'cmd' ? quoteCmd : quotePosix
  return `${values.map(quote).join(' ')}\r`
}
