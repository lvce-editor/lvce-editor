import { expect, jest, test } from '@jest/globals'

const invoke = jest.fn<(...args: readonly unknown[]) => Promise<unknown>>()
const configureSessionReplay = jest.fn<(...args: readonly unknown[]) => Promise<string>>().mockResolvedValue('session-id')
const execute = jest.fn<any>()
const get = jest.fn<any>()
jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ configureSessionReplay, invoke }))
jest.unstable_mockModule('../src/parts/Command/Command.js', () => ({ execute }))
jest.unstable_mockModule('../src/parts/Location/Location.js', () => ({
  getHref: () => 'https://lvce-editor.dev/?allowAnonymous=true&folder=test#token',
}))
jest.unstable_mockModule('../src/parts/Preferences/Preferences.js', () => ({ get }))
jest.unstable_mockModule('../src/parts/Product/Product.js', () => ({ getBackendUrl: () => 'https://backend.example' }))
const SessionReplay = await import('../src/parts/SessionReplay/SessionReplay.js')

test('local recording and upload have independent settings', async () => {
  get.mockImplementation((key) => (key === 'sessionReplay.uploadEnabled' ? true : undefined))
  invoke.mockResolvedValue('session-id')
  await SessionReplay.startRecording({ accessToken: 'test-token' }, true)
  expect(configureSessionReplay).toHaveBeenCalledWith({
    endpoint: 'https://backend.example/session-replay?allowAnonymous=true',
    local: false,
    recordPointerMovement: true,
    token: 'test-token',
    upload: true,
  })
})

test('download exports the versioned worker recording', async () => {
  const session = { events: [], id: 'test', version: 1 }
  invoke.mockResolvedValue(session)
  await SessionReplay.downloadSession()
  expect(execute).toHaveBeenCalledWith('Download.downloadJson', session, 'test.json')
})

test('replay link drops original workspace and authentication parameters', async () => {
  await SessionReplay.replaySession('test-id')
  expect(execute).toHaveBeenCalledWith('Open.openUrl', 'https://lvce-editor.dev/?replayId=test-id')
})

test('file replay opens a separate replay layout', async () => {
  await SessionReplay.openSession()
  expect(execute).toHaveBeenCalledWith('Open.openUrl', 'https://lvce-editor.dev/?sessionReplay=true')
})

test('replay current session flushes buffered events before opening the replay', async () => {
  const GetSessionId = await import('../src/parts/GetSessionId/GetSessionId.js')
  GetSessionId.state.sessionId = 'current-id'
  get.mockImplementation((key) => key === 'sessionReplay.enabled')
  invoke.mockReset()
  execute.mockReset()
  invoke.mockRejectedValue(new Error('upload failed'))
  await SessionReplay.replayCurrentSession()
  expect(invoke).toHaveBeenCalledWith('SessionReplay.flush')
  expect(execute).toHaveBeenCalledWith('Open.openUrl', 'https://lvce-editor.dev/?replayId=current-id')
  expect(invoke.mock.invocationCallOrder[0]).toBeLessThan(execute.mock.invocationCallOrder[0])
})
