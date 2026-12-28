import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import * as GlobalEventBus from '../src/parts/GlobalEventBus/GlobalEventBus.js'
import * as PreferencesState from '../src/parts/PreferencesState/PreferencesState.js'

const workspaceUri = 'remote-ssh://user@host/work'
const workspaceState = { workspaceUri }
const invoke = jest.fn<(...args: readonly any[]) => Promise<any>>()
const executeViewletCommand = jest.fn<(...args: readonly any[]) => Promise<void>>()
const instances: any[] = []

/* eslint-disable jest/no-restricted-jest-methods */
jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => ({ invoke }))
jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({ executeViewletCommand }))
jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => ({ getValues: () => instances }))
jest.unstable_mockModule('../src/parts/Workspace/Workspace.js', () => ({ state: workspaceState }))
jest.unstable_mockModule('../src/parts/Preferences/Preferences.js', () => ({ get: PreferencesState.get }))
/* eslint-enable jest/no-restricted-jest-methods */

const AutoForwardPorts = await import('../src/parts/AutoForwardPorts/AutoForwardPorts.ts')
const PortProvider = await import('../src/parts/PortProvider/PortProvider.ts')

const print = (uid: number, text: string, uri = workspaceUri): void => {
  AutoForwardPorts.handleTerminalData(uid, uri, new TextEncoder().encode(text))
}

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

const getCalls = (command: string): readonly any[] => invoke.mock.calls.filter((call) => call[1] === command).map((call) => call.slice(2))

let port = 5000

beforeEach(() => {
  port++
  workspaceState.workspaceUri = workspaceUri
  PreferencesState.set('ports.autoForward', true)
  instances.length = 0
  executeViewletCommand.mockReset()
  executeViewletCommand.mockResolvedValue()
  invoke.mockReset()
  invoke.mockImplementation(async (_method, _command, _uri, remotePort) => ({ localPort: 40_000, remotePort }))
})

afterEach(() => {
  AutoForwardPorts.disposeTerminal(1)
  AutoForwardPorts.disposeTerminal(2)
})

test('forwards a port printed in the terminal once', async () => {
  print(1, `Local: http://localhost:\u001B[1m${port}\u001B[22m/\r\n`)
  print(1, `Local: http://localhost:${port}/\r\n`)
  await flush()
  expect(getCalls('remote-ssh.forwardPort')).toEqual([[workspaceUri, port]])
})

test('forwards a port that is split between chunks', async () => {
  const digits = `${port}`
  print(1, `http://localhost:${digits.slice(0, 2)}`)
  expect(invoke).not.toHaveBeenCalled()
  print(1, `${digits.slice(2)}/\r\n`)
  expect(getCalls('remote-ssh.forwardPort')).toEqual([[workspaceUri, port]])
})

test('does nothing when the setting is disabled', async () => {
  PreferencesState.set('ports.autoForward', false)
  const uri = `http://localhost:${port}/`
  print(1, `${uri}\r\n`)
  await expect(AutoForwardPorts.resolveUrl(workspaceUri, uri)).resolves.toBe(uri)
  expect(invoke).not.toHaveBeenCalled()
})

test.each(['', 'file:///work', 'remote-server://host/work', 'codespaces://host/work'])('ignores other workspaces: %s', async (uri) => {
  workspaceState.workspaceUri = uri
  print(1, `http://localhost:${port}/\r\n`, uri)
  await expect(AutoForwardPorts.resolveUrl(uri, `http://localhost:${port}/`)).resolves.toBe(`http://localhost:${port}/`)
  expect(invoke).not.toHaveBeenCalled()
})

test('does not reconnect to a previous workspace', async () => {
  workspaceState.workspaceUri = 'file:///work'
  print(1, `http://localhost:${port}/\r\n`)
  await expect(AutoForwardPorts.resolveUrl(workspaceUri, `http://localhost:${port}/`)).resolves.toBe(`http://localhost:${port}/`)
  expect(invoke).not.toHaveBeenCalled()
})

test('opening a link waits for its port and uses the local address', async () => {
  let finish: (value: unknown) => void = () => {}
  invoke.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  print(1, `http://localhost:${port}/\r\n`)
  const settled = jest.fn()
  const promise = AutoForwardPorts.resolveUrl(workspaceUri, `http://localhost:${port}/a?b=1#c`).then((value) => {
    settled()
    return value
  })
  await flush()
  expect(settled).not.toHaveBeenCalled()
  finish({ localPort: 40_123, remotePort: port })
  await expect(promise).resolves.toBe('http://localhost:40123/a?b=1#c')
})

test.each(['127.0.0.1', '[::1]', '0.0.0.0'])('opens %s through the local end of the tunnel', async (host) => {
  await expect(AutoForwardPorts.resolveUrl(workspaceUri, `http://${host}:${port}/`)).resolves.toBe('http://127.0.0.1:40000/')
})

test('keeps external links', async () => {
  await expect(AutoForwardPorts.resolveUrl(workspaceUri, 'https://example.com:5173/')).resolves.toBe('https://example.com:5173/')
  expect(invoke).not.toHaveBeenCalled()
})

test('opening a link retries a failed forward and reports its error', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  invoke.mockRejectedValue(new Error('forwarding is disabled'))
  print(1, `http://localhost:${port}/\r\n`)
  await flush()
  expect(warn).toHaveBeenCalledTimes(1)
  await expect(AutoForwardPorts.resolveUrl(workspaceUri, `http://localhost:${port}/`)).rejects.toThrow('forwarding is disabled')
  invoke.mockResolvedValue({ localPort: 0 })
  await expect(AutoForwardPorts.resolveUrl(workspaceUri, `http://localhost:${port}/`)).rejects.toThrow('invalid local forwarding port')
  warn.mockRestore()
})

test('does not forward a port again after the user stopped it', async () => {
  print(1, `http://localhost:${port}/\r\n`)
  await flush()
  await PortProvider.stopForwardPort(workspaceUri, port)
  print(1, `http://localhost:${port}/\r\n`)
  print(2, `http://localhost:${port}/\r\n`)
  await flush()
  expect(getCalls('remote-ssh.forwardPort')).toHaveLength(1)
  // Opening the link is an explicit request.
  await AutoForwardPorts.resolveUrl(workspaceUri, `http://localhost:${port}/`)
  expect(getCalls('remote-ssh.forwardPort')).toHaveLength(2)
})

test('adds the port to open ports views of the workspace', async () => {
  instances.push({ moduleId: 'Ports', state: { uid: 71 } }, { moduleId: 'Ports', state: { uid: 71 } }, { moduleId: 'Terminals', state: { uid: 72 } })
  print(1, `http://localhost:${port}/\r\n`)
  await flush()
  expect(executeViewletCommand.mock.calls).toEqual([
    [71, 'addPort', { active: true, forwardedAddress: 'localhost:40000', origin: 'Remote SSH', port, runningProcess: '' }],
  ])
})

test('does not show a port that was stopped while it was being forwarded', async () => {
  instances.push({ moduleId: 'Ports', state: { uid: 71 } })
  print(1, `http://localhost:${port}/\r\n`)
  await PortProvider.stopForwardPort(workspaceUri, port)
  await flush()
  expect(executeViewletCommand).not.toHaveBeenCalled()
})

test('releases forwarded ports when opening another folder on the same host', async () => {
  print(1, `http://localhost:${port}/\r\n`)
  await flush()
  workspaceState.workspaceUri = 'remote-ssh://user@host/other'
  await GlobalEventBus.emitEvent('workspace.change', '/other')
  expect(getCalls('remote-ssh.stopForwardPort')).toContainEqual([workspaceUri, port])
  // Returning to the workspace can forward the port again.
  workspaceState.workspaceUri = workspaceUri
  print(2, `http://localhost:${port}/\r\n`)
  expect(getCalls('remote-ssh.forwardPort')).toHaveLength(2)
})

test('leaves cleanup to the closed connection when leaving the host', async () => {
  print(1, `http://localhost:${port}/\r\n`)
  await flush()
  workspaceState.workspaceUri = 'file:///work'
  await GlobalEventBus.emitEvent('workspace.change', '/work')
  expect(getCalls('remote-ssh.stopForwardPort')).toEqual([])
})
