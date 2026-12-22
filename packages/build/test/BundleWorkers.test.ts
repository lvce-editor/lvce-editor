import { expect, test } from '@jest/globals'
import * as BundleWorkers from '../src/parts/BundleWorkers/BundleWorkers.ts'

test('electron builds run workers inside the renderer worker', () => {
  expect(BundleWorkers.shouldBundleInProcessWorkers({ platform: 'electron', memoryOptimized: false })).toBe(true)
})

test('web and server builds keep separate workers', () => {
  expect(BundleWorkers.shouldBundleInProcessWorkers({ platform: 'web', memoryOptimized: false })).toBe(false)
  expect(BundleWorkers.shouldBundleInProcessWorkers({ platform: 'remote', memoryOptimized: false })).toBe(false)
})

test('memory optimized web builds run workers inside the renderer worker', () => {
  expect(BundleWorkers.shouldBundleInProcessWorkers({ platform: 'web', memoryOptimized: true })).toBe(true)
})
