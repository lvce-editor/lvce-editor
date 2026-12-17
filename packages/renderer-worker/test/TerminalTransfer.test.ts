import { beforeEach, expect, jest, test } from '@jest/globals'

const instances = new Map<number, any>()
const invoke = jest.fn<(...args: any[]) => Promise<any>>()
const render = jest.fn<(...args: any[]) => Promise<any>>()
const dispose = jest.fn<(...args: any[]) => Promise<any>>()
const resize = jest.fn<(...args: any[]) => Promise<any>>()
const execute = jest.fn<(...args: any[]) => Promise<any>>()
const send = jest.fn<(...args: any[]) => Promise<any>>()
jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => ({ getInstance: (uid) => instances.get(uid) }))
jest.unstable_mockModule('../src/parts/ApplicationRegistry/ApplicationRegistry.ts', () => ({ getOwner: () => 'app-1' }))
jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({ dispose, executeViewletCommand: execute, resize }))
jest.unstable_mockModule('../src/parts/MainAreaWorker/MainAreaWorker.js', () => ({ invoke }))
jest.unstable_mockModule('../src/parts/RenderMainAreaPending/RenderMainAreaPending.ts', () => ({ renderMainAreaPending: render }))
jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke: send }))
const Transfer = await import('../src/parts/TerminalTransfer/TerminalTransfer.js')

beforeEach(() => {
  jest.resetAllMocks()
  Transfer.forget(300)
  instances.clear()
  instances.set(100, { moduleId: 'Main', state: { uid: 100 } })
  instances.set(200, {
    moduleId: 'Terminals',
    state: { tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [300, 301], uid: 300 }], uid: 200 },
  })
  instances.set(300, { moduleId: 'Terminal2', state: { disposed: false, uid: 300 } })
  resize.mockResolvedValue([])
})

test('round trip preserves the same live terminal and rejects duplicate ownership claims', async () => {
  expect(await Transfer.takePanelTerminal(100, 200, 300)).toMatchObject({ icon: '/icons/terminal-bash.svg', label: 'bash', uid: 300 })
  expect(await Transfer.takePanelTerminal(100, 200, 300)).toBeUndefined()
  Transfer.commit(300, 100)
  expect(await Transfer.takePanelTerminal(100, 200, 300)).toBeUndefined()
  expect(Transfer.beginPanelTransfer(100, 200, 300)).toBe(true)
  await Transfer.attachPanelTerminal(100, 200, 300, 'bash', '/icons/terminal-bash.svg')
  expect(execute.mock.calls).toEqual([
    [200, 'detachTerminal', 300],
    [200, 'attachTerminal', { icon: 'terminal-bash', label: 'bash', uid: 300 }],
  ])
  expect(dispose).not.toHaveBeenCalled()
})

test('rollback restores the split position without disposing the session', async () => {
  await Transfer.takePanelTerminal(100, 200, 300)
  await Transfer.rollback(300)
  expect(execute).toHaveBeenLastCalledWith(200, 'attachTerminal', { groupUid: 300, icon: 'terminal-bash', label: 'bash', uid: 300 }, 0, 0)
  expect(dispose).not.toHaveBeenCalled()
})

test('exit while moving to main rejects the commit and disposes without resurrecting the tab', async () => {
  await Transfer.takePanelTerminal(100, 200, 300)
  expect(await Transfer.handleExit(300)).toBe(true)
  expect(() => Transfer.commit(300, 100)).toThrow('Terminal exited during transfer')
  await Transfer.rollback(300)
  expect(dispose).toHaveBeenCalledWith(300)
  expect(execute).toHaveBeenCalledTimes(1)
})

test('exit while moving back removes the new panel entry before releasing the main tab', async () => {
  await Transfer.takePanelTerminal(100, 200, 300)
  Transfer.commit(300, 100)
  execute.mockImplementationOnce(async () => {
    await Transfer.handleExit(300)
  })
  expect(Transfer.beginPanelTransfer(100, 200, 300)).toBe(true)
  await Transfer.attachPanelTerminal(100, 200, 300, 'bash', '/icons/terminal-bash.svg')
  expect(execute).toHaveBeenLastCalledWith(200, 'handleTerminalExit', 300)
  expect(invoke).not.toHaveBeenCalled()
})

test('failed panel attachment retains main ownership and removes any partial panel entry', async () => {
  await Transfer.takePanelTerminal(100, 200, 300)
  Transfer.commit(300, 100)
  Transfer.beginPanelTransfer(100, 200, 300)
  execute.mockRejectedValueOnce(new Error('render failed'))
  await expect(Transfer.attachPanelTerminal(100, 200, 300, 'bash', 'terminal-bash')).rejects.toThrow('render failed')
  expect(execute).toHaveBeenLastCalledWith(200, 'detachTerminal', 300)
  await Transfer.cancelPanelTransfer(300)
  await Transfer.handleExit(300)
  expect(invoke).toHaveBeenCalledWith('MainArea.handleTerminalExit', 100, 300)
  expect(dispose).toHaveBeenCalledWith(300)
})

test('closed terminals and invalid sources do not transfer', async () => {
  expect(await Transfer.takePanelTerminal(100, 999, 300)).toBeUndefined()
  expect(await Transfer.takePanelTerminal(100, 200, 999)).toBeUndefined()
  expect(Transfer.beginPanelTransfer(100, 200, 300)).toBe(false)
  expect(await Transfer.handleExit(300)).toBe(false)
  expect(execute).not.toHaveBeenCalled()
})

test('resizes the existing terminal rather than creating another', async () => {
  const bounds = { height: 500, width: 800, x: 0, y: 0 }
  resize.mockResolvedValue([['Viewlet.setBounds', 300, bounds]])
  await Transfer.resize(300, bounds)
  expect(resize).toHaveBeenCalledWith(300, bounds)
  expect(send).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.setBounds', 300, bounds]])
})
