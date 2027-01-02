/* eslint-disable jest/no-restricted-jest-methods, unit-test/no-real-timers, virtual-dom/prefer-state-destructuring, @typescript-eslint/prefer-readonly-parameter-types, @typescript-eslint/explicit-function-return-type -- Mirrors ESM module mocking used by the other worker tests; the flush helper waits one timer tick. */
import { beforeEach, expect, jest, test } from '@jest/globals'

const state = {
  created: false,
  invocations: [] as unknown[][],
}

const invoke = jest.fn(async (...args: readonly unknown[]): Promise<unknown> => {
  state.invocations.push([...args])
  if (args[0] === 'Extensions.getVsCodeCompatibility') {
    return true
  }
  return undefined
})

jest.unstable_mockModule('../src/parts/GetOrCreateWorker/GetOrCreateWorker.js', () => ({
  getOrCreateWorker: jest.fn(() => ({
    dispose: jest.fn(),
    invoke,
    invokeAndTransfer: jest.fn(),
    isCreated: () => state.created,
    restart: jest.fn(),
  })),
}))

const ExtensionManagementWorker = await import('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js')
const ExtensionManagement = await import('../src/parts/ExtensionManagement/ExtensionManagement.js')
const GlobalEventBus = await import('../src/parts/GlobalEventBus/GlobalEventBus.js')
const PreferencesState = await import('../src/parts/PreferencesState/PreferencesState.js')

const settingId = 'extensionHost.vscodeCompatibility'

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

const changePreferences = async (values: Record<string, unknown>): Promise<void> => {
  PreferencesState.setAll({ ...PreferencesState.getAll(), ...values })
  await GlobalEventBus.emitEvent('preferences.changed')
  await flush()
}

const getForwardedChanges = (): unknown[][] => {
  return state.invocations.filter(([method]) => method === 'Extensions.handleVsCodeCompatibilitySettingChanged')
}

beforeEach(() => {
  state.created = false
  state.invocations.length = 0
  invoke.mockClear()
  GlobalEventBus.state.listenerMap = Object.create(null)
  PreferencesState.setAll({})
})

test('forwards a setting change to a running worker exactly once per real change', async () => {
  state.created = true
  ExtensionManagementWorker.hydrateVsCodeCompatibilitySetting()

  await changePreferences({ [settingId]: 'on' })
  await changePreferences({ [settingId]: 'on' })
  await changePreferences({ [settingId]: 'off' })

  expect(getForwardedChanges()).toStrictEqual([
    ['Extensions.handleVsCodeCompatibilitySettingChanged'],
    ['Extensions.handleVsCodeCompatibilitySettingChanged'],
  ])
})

test('unrelated preference changes send nothing to the worker', async () => {
  state.created = true
  ExtensionManagementWorker.hydrateVsCodeCompatibilitySetting()

  await changePreferences({ 'editor.fontSize': 16 })
  await changePreferences({ 'files.autoSave': 'afterDelay' })

  expect(state.invocations).toStrictEqual([])
})

test('unknown values count as off, so a change to an unknown value is not forwarded', async () => {
  state.created = true
  ExtensionManagementWorker.hydrateVsCodeCompatibilitySetting()

  await changePreferences({ [settingId]: 'yes' })
  await changePreferences({ [settingId]: undefined })

  expect(getForwardedChanges()).toStrictEqual([])
})

test('a change does not start the worker when it is not running', async () => {
  state.created = false
  ExtensionManagementWorker.hydrateVsCodeCompatibilitySetting()

  await changePreferences({ [settingId]: 'on' })

  expect(state.invocations).toStrictEqual([])
})

test('the initial value is read after hydrate, so a setting already on is not resent', async () => {
  state.created = true
  PreferencesState.setAll({ [settingId]: 'on' })
  ExtensionManagementWorker.hydrateVsCodeCompatibilitySetting()

  await changePreferences({ [settingId]: 'on' })

  expect(state.invocations).toStrictEqual([])
})

test('handleVsCodeCompatibilityChanged emits the change event with a boolean', async () => {
  const received: unknown[] = []
  GlobalEventBus.addListener('extensionManagement.vscodeCompatibilityChanged', (value: unknown) => {
    received.push(value)
  })

  await ExtensionManagement.handleVsCodeCompatibilityChanged(true)
  await ExtensionManagement.handleVsCodeCompatibilityChanged(undefined)
  await flush()

  expect(received).toStrictEqual([true, false])
})

test('getVsCodeCompatibility does not start the worker while it is not running', async () => {
  state.created = false

  await expect(ExtensionManagement.getVsCodeCompatibility()).resolves.toBe(false)
  expect(state.invocations).toStrictEqual([])
})

test('getVsCodeCompatibility asks the running worker', async () => {
  state.created = true

  await expect(ExtensionManagement.getVsCodeCompatibility()).resolves.toBe(true)
  expect(state.invocations).toStrictEqual([['Extensions.getVsCodeCompatibility']])
})
