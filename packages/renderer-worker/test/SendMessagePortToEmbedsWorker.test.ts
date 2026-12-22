import { beforeEach, expect, jest, test } from '@jest/globals'

const dispose = jest.fn()
const invokeAndTransfer = jest.fn<(...args: readonly unknown[]) => Promise<void>>()

jest.unstable_mockModule('../src/parts/EmbedsWorker/EmbedsWorker.js', () => ({
  dispose,
  invoke: jest.fn(() => 12),
  invokeAndTransfer,
}))

jest.unstable_mockModule('../src/parts/GetWindowId/GetWindowId.js', () => ({ getWindowId: jest.fn(() => 7) }))

const ElectronWebContentsView = await import('../src/parts/ElectronWebContentsView/ElectronWebContentsView.js')
const SendMessagePortToEmbedsWorker = await import('../src/parts/SendMessagePortToEmbedsWorker/SendMessagePortToEmbedsWorker.js')

beforeEach(() => {
  jest.clearAllMocks()
  invokeAndTransfer.mockResolvedValue(undefined)
})

test('keeps the embeds worker alive for an extension after the last browser view is closed', async () => {
  const port = {}
  await SendMessagePortToEmbedsWorker.sendMessagePortToEmbedsWorker(port)
  expect(invokeAndTransfer).toHaveBeenCalledWith('HandleExtensionMessagePort.handleExtensionMessagePort', port)

  await ElectronWebContentsView.createWebContentsView(0, [])
  await ElectronWebContentsView.disposeWebContentsView(12)
  expect(dispose).not.toHaveBeenCalled()

  await ElectronWebContentsView.releaseWebContentsView()
  expect(dispose).toHaveBeenCalledTimes(1)
})

test('releases the embeds worker when the port cannot be sent', async () => {
  invokeAndTransfer.mockRejectedValue(new Error('launch failed'))

  await expect(SendMessagePortToEmbedsWorker.sendMessagePortToEmbedsWorker({})).rejects.toThrow('launch failed')

  expect(dispose).toHaveBeenCalledTimes(1)
})
