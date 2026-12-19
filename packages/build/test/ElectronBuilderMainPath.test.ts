import { expect, test } from '@jest/globals'
import { memoryOptimizedMainProcessPath } from '../src/parts/BundleMemoryOptimizedMainProcess/BundleMemoryOptimizedMainProcess.ts'
import { getMainPath } from '../src/parts/ElectronBuilder/ElectronBuilder.ts'

test('electron-builder apps start from the regular main process', () => {
  expect(getMainPath({ bundleMainProcess: true, memoryOptimized: false })).toBe('packages/main-process/dist/mainProcessMain.js')
  expect(getMainPath({ bundleMainProcess: false, memoryOptimized: false })).toBe('packages/main-process/src/mainProcessMain.js')
})

test('memory optimized electron-builder apps start from the combined main process', () => {
  expect(getMainPath({ bundleMainProcess: true, memoryOptimized: true })).toBe(memoryOptimizedMainProcessPath)
  expect(getMainPath({ bundleMainProcess: false, memoryOptimized: true })).toBe(memoryOptimizedMainProcessPath)
})
