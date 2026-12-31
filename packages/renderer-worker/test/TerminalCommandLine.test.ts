import { expect, test } from '@jest/globals'

const TerminalCommandLine = await import('../src/parts/TerminalCommandLine/TerminalCommandLine.ts')

test('posix shells keep spaces, quotes and metacharacters literal', () => {
  const line = TerminalCommandLine.createCommandLine('/bin/bash', 'npm', ['run', "it's $HOME; `id` && rm -rf x"])
  expect(line).toBe(`'npm' 'run' 'it'\\''s $HOME; \`id\` && rm -rf x'\r`)
})

test('posix quoting is used for zsh, sh and fish', () => {
  for (const shell of ['zsh', '/usr/bin/sh', 'fish']) {
    expect(TerminalCommandLine.createCommandLine(shell, 'node', ['a b'])).toBe("'node' 'a b'\r")
  }
})

test('posix quoting does not expand a script path containing a semicolon', () => {
  expect(TerminalCommandLine.createCommandLine('bash', 'bash', ['/workspace/a ; $(touch nope).sh'])).toBe("'bash' '/workspace/a ; $(touch nope).sh'\r")
})

const rightSingleQuote = '\u{2019}'

test('powershell doubles single quotes including typographic ones and uses the call operator', () => {
  const line = TerminalCommandLine.createCommandLine('C:\\Program Files\\PowerShell\\7\\pwsh.exe', 'npm.cmd', ["it's", `a${rightSingleQuote}b`, '$env:PATH'])
  expect(line).toBe(`& 'npm.cmd' 'it''s' 'a${rightSingleQuote}${rightSingleQuote}b' '$env:PATH'\r`)
})

test('powershell is detected from its executable name without the extension', () => {
  expect(TerminalCommandLine.createCommandLine('powershell.exe', 'node', ['x y'])).toBe("& 'node' 'x y'\r")
  expect(TerminalCommandLine.createCommandLine('pwsh', 'node', ['x y'])).toBe("& 'node' 'x y'\r")
})

test('cmd quotes arguments with spaces and doubles embedded double quotes', () => {
  expect(TerminalCommandLine.createCommandLine('C:\\Windows\\System32\\cmd.exe', 'C:\\Program Files\\nodejs\\npm.cmd', ['run', 'say "hi" & exit'])).toBe(
    '"C:\\Program Files\\nodejs\\npm.cmd" "run" "say ""hi"" & exit"\r',
  )
})

test('a line break in a command is rejected so it cannot submit early', () => {
  expect(() => TerminalCommandLine.createCommandLine('bash', 'npm', ['run', 'a\nexit'])).toThrow('cannot contain line breaks')
})
