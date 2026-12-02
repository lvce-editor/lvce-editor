import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/MainProcess/MainProcess.ts', () => ({
  invoke: jest.fn(),
}))

jest.unstable_mockModule('../src/parts/Process/Process.ts', () => ({
  exit: jest.fn(),
}))

const Exit = await import('../src/parts/Exit/Exit.ts')
const MainProcess = await import('../src/parts/MainProcess/MainProcess.ts')
const Process = await import('../src/parts/Process/Process.ts')

beforeEach(() => {
  jest.clearAllMocks()
})

test('exits through the main process when no status is specified', () => {
  Exit.exit()

  expect(MainProcess.invoke).toHaveBeenCalledWith('Exit.exit')
  expect(Process.exit).not.toHaveBeenCalled()
})

test.each([0, 1])('exits the shared process with the explicit status %d', (code) => {
  Exit.exit(code)

  expect(Process.exit).toHaveBeenCalledWith(code)
  expect(MainProcess.invoke).not.toHaveBeenCalled()
})
