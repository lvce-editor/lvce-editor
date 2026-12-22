import { expect, jest, test } from '@jest/globals'

const setJsonObjects = jest.fn(async (..._args: any[]) => {})
const setJson = jest.fn(async (..._args: any[]) => {})

jest.unstable_mockModule('../src/parts/GetStateToSave/GetStateToSave.js', () => ({
  getStateToSave: async () => ({ instances: { Layout: { x: 1 } }, workspace: { path: '/test' } }),
}))
jest.unstable_mockModule('../src/parts/InstanceStorage/InstanceStorage.js', () => ({ setJsonObjects }))
jest.unstable_mockModule('../src/parts/SessionStorage/SessionStorage.js', () => ({ setJson }))

const { saveBuiltinState } = await import('../src/parts/SaveBuiltinState/SaveBuiltinState.js')

test('saves the workspace and all views with one local storage write', async () => {
  await saveBuiltinState()
  expect(setJsonObjects).toHaveBeenCalledTimes(1)
  expect(setJsonObjects).toHaveBeenCalledWith({ Layout: { x: 1 }, workspace: { path: '/test' } })
  expect(setJson).toHaveBeenCalledWith('workspace', { path: '/test' })
})
