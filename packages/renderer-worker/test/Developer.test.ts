import { beforeAll, beforeEach, expect, jest, test } from '@jest/globals'
import * as LifeCycle from '../src/parts/LifeCycle/LifeCycle.js'
import * as ModuleId from '../src/parts/ModuleId/ModuleId.js'
import * as PlatformType from '../src/parts/PlatformType/PlatformType.js'

beforeEach(() => {
  jest.resetAllMocks()
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

jest.unstable_mockModule('../src/parts/SharedProcess/SharedProcess.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})
jest.unstable_mockModule('../src/parts/Download/Download.js', () => {
  return {
    downloadJson: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})
jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => {
  return {
    getAllStates: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => {
  return {
    assetDir: '',
    getConfigPath: jest.fn(() => {
      throw new Error('not implemented')
    }),
    getLogsDir: jest.fn(() => {
      throw new Error('not implemented')
    }),
    getPlatform: jest.fn(() => {
      return PlatformType.Remote
    }),
    platform: PlatformType.Remote,
  }
})
jest.unstable_mockModule('../src/parts/ProcessExplorer/ProcessExplorer.js', () => {
  return {
    open: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

const ProcessExplorer = await import('../src/parts/ProcessExplorer/ProcessExplorer.js')

const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')
const SharedProcess = await import('../src/parts/SharedProcess/SharedProcess.js')
const Command = await import('../src/parts/Command/Command.js')
const Viewlet = await import('../src/parts/Viewlet/Viewlet.js')
const Download = await import('../src/parts/Download/Download.js')

const Developer = await import('../src/parts/Developer/Developer.js')

beforeAll(() => {
  Command.setLoad((moduleId) => {
    switch (moduleId) {
      case ModuleId.Download:
        return import('../src/parts/Download/Download.ipc.js')
      case ModuleId.OpenNativeFolder:
        return import('../src/parts/OpenNativeFolder/OpenNativeFolder.ipc.js')
      case ModuleId.Viewlet:
        return import('../src/parts/Viewlet/Viewlet.ipc.js')
      default:
        throw new Error(`module not found ${moduleId}`)
    }
  })
})

// // TODO maybe put toMarkdownTable into another file (not sure where since it is only used in Developer.js currently)
// test('toMarkdownTable', () => {
//   expect(
//     Developer.toMarkdownTable(
//       ['Name', 'Duration'],
//       [
//         ['code/openWorkspace', '14.50ms'],
//         ['code/loadMain', '48.20ms'],
//         ['code/loadSideBar', '15.20ms'],
//         ['code/showWorkbench', '6.50ms'],
//         ['code/loadPanel', '26.90ms'],
//         ['code/loadActivityBar', '19.30ms'],
//       ]
//     )
//   ).toEqual(
//     `
// | Name                 | Duration |
// |----------------------|----------|
// | code/openWorkspace   | 14.50ms  |
// | code/loadMain        | 48.20ms  |
// | code/loadSideBar     | 15.20ms  |
// | code/showWorkbench   | 6.50ms   |
// | code/loadPanel       | 26.90ms  |
// | code/loadActivityBar | 19.30ms  |
// `.trimStart()
//   )
// })

// TODO test error handling when electron result has invalid shape like
// {
//   entries: [ {}, {}, {}, {}, {}, {} ],
//   timeOrigin: 1646733234418.877
// }
// it should still show the other entries and show n/a for electron entries
// and possibly log an error to the console

test.skip('startupPerformance', async () => {
  // @ts-ignore
  LifeCycle.state.phase = LifeCycle.PHASE_TWELVE
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  // @ts-ignore
  SharedProcess.invoke.mockImplementation((method, ...parameters) => {
    switch (method) {
      case 200:
        return {
          bootstrapComplete: 25.16905999975279,
          duration: 1427.8611280000769,
          entryType: 'node',
          environment: 11.306466999929398,
          idleTime: 1218.696944,
          loopExit: -1,
          loopStart: 30.154075999744236,
          name: 'node',
          nodeStart: 0.1311999997124076,
          startTime: 0,
          v8Start: 0.742397999856621,
        }
      case 8309:
        return {
          entries: [
            {
              detail: null,
              duration: 0,
              entryType: 'mark',
              name: 'code/appReady',
              startTime: 277.44424299895763,
            },
            {
              detail: null,
              duration: 0,
              entryType: 'mark',
              name: 'code/serverReady',
              startTime: 337.72121299803257,
            },
          ],
          timeOrigin: 1_639_505_170_123.671,
        }
      default:
        throw new Error('unexpected message')
    }
  })
  globalThis.performance = {
    // @ts-ignore
    getEntriesByType: jest.fn(() => [
      {
        duration: 22.12345,
        name: 'loadMain',
        startTime: 11.12345,
      },
    ]),
    timeOrigin: 1_639_505_170_333.671,
  }
  // @ts-ignore
  globalThis.PerformanceObserver = class {
    observe() {}
    takeRecords() {
      return []
    }

    disconnect() {}
  }
  await Developer.getStartupPerformanceContent()
  expect(RendererProcess.state.send).toHaveBeenCalledWith([
    2134,
    expect.any(Number),
    'perf://Startup Performance',
    'markdown',
    {
      id: expect.any(Number),
      lines: `# Startup Performance

## main-process

| Name             | Start Time | Duration |
|------------------|------------|----------|
| code/appReady    | 277.44ms   | 0.00ms   |
| code/serverReady | 337.72ms   | 0.00ms   |


## renderer-worker (+210.00ms)

| Name     | Start Time | Duration |
|----------|------------|----------|
| loadMain | 221.12ms   | 22.12ms  |


## Web Vitals

| Name                   | Start Time |
|------------------------|------------|
| first-paint            | -1.00ms    |
| firstContentfulPaint   | -1.00ms    |
| largestContentfulPaint | -1.00ms    |


## Node Startup Timing

| Name              | Value     |
|-------------------|-----------|
| name              | node      |
| entryType         | node      |
| startTime         | 0         |
| duration          | 1427.86ms |
| nodeStart         | 0.13ms    |
| v8Start           | 0.74ms    |
| bootstrapComplete | 25.17ms   |
| environment       | 11.31ms   |
| loopStart         | 30.15ms   |
| loopExit          | -1        |
| idleTime          | 1218.70ms |


## Extension Host
`.split('\n'),
    },
  ])
  // @ts-ignore
  delete globalThis.performance
})

test.skip('monitorPerformance', async () => {
  // @ts-ignore
  SharedProcess.invoke.mockImplementation((method, ...parameters) => {
    switch (method) {
      case 284:
        return {
          arrayBuffers: 85_610,
          external: 1_654_987,
          heapTotal: 11_350_016,
          heapUsed: 8_160_336,
          rss: 60_567_552,
        }
      case 393:
        return {
          arrayBuffers: 85_610,
          external: 1_654_987,
          heapTotal: 11_350_016,
          heapUsed: 8_160_336,
          rss: 60_567_552,
        }
      default:
        throw new Error('unexpected message')
    }
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {
    return {
      jsHeapSizeLimit: 2_172_649_472,
      totalJSHeapSize: 2_822_704,
      usedJSHeapSize: 2_400_652,
    }
  })

  globalThis.performance = {
    // @ts-ignore
    memory: {
      jsHeapSizeLimit: 2_172_649_472,
      totalJSHeapSize: 2_822_704,
      usedJSHeapSize: 2_400_652,
    },
  }
  // @ts-ignore
  SharedProcess.state.totalSent = 379
  // @ts-ignore
  SharedProcess.state.totalReceived = 1693
  await Developer.getMemoryUsageContent()
  expect(SharedProcess.invoke).toHaveBeenCalledWith({
    id: 1,
    jsonrpc: '2.0',
    method: 284,
    params: [],
  })
  expect(RendererProcess.invoke).toHaveBeenCalledWith([
    2134,
    expect.any(Number),
    'perf://Monitor Performance',
    'unknown',
    {
      id: expect.any(Number),
      lines: `## Shared Process

| Name         | Memory  |
|--------------|---------|
| rss          | 60.6 MB |
| heapTotal    | 11.4 MB |
| heapUsed     | 8.16 MB |
| external     | 1.65 MB |
| arrayBuffers | 85.6 kB |


## Extension Host

| Name         | Memory  |
|--------------|---------|
| rss          | 60.6 MB |
| heapTotal    | 11.4 MB |
| heapUsed     | 8.16 MB |
| external     | 1.65 MB |
| arrayBuffers | 85.6 kB |


## Renderer Worker / Renderer Process

| Name              | Value   |
|-------------------|---------|
| jsHeapSizeLimit   | 2.17 GB |
| Total JS HeapSize | 2.82 MB |
| Used JS HeapSize  | 2.4 MB  |
| Sent              | 379 B   |
| Received          | 1.69 kB |

`.split('\n'),
    },
  ])
  // @ts-ignore
  delete globalThis.performance
})

// TODO test createSharedProcessHeapSnapshot error

test('createSharedProcessHeapSnapshot', async () => {
  // @ts-ignore
  SharedProcess.invoke.mockImplementation((method, ...parameters) => {
    switch (method) {
      case 'Developer.createSharedProcessHeapSnapshot':
        return null
      default:
        throw new Error('unexpected message')
    }
  })
  await Developer.createSharedProcessHeapSnapshot()
  expect(SharedProcess.invoke).toHaveBeenCalledTimes(1)
  expect(SharedProcess.invoke).toHaveBeenCalledWith('Developer.createSharedProcessHeapSnapshot')
})

test('open process explorer', async () => {
  // @ts-ignore
  ProcessExplorer.open.mockImplementation(() => {})
  await Developer.openProcessExplorer()
  expect(ProcessExplorer.open).toHaveBeenCalledTimes(1)
})

test('open process explorer - error', async () => {
  // @ts-ignore
  ProcessExplorer.open.mockImplementation(async () => {
    throw new TypeError('x is not a function')
  })
  await expect(Developer.openProcessExplorer()).rejects.toThrow(new TypeError('x is not a function'))
})

test('showGpuInfo', async () => {
  // @ts-ignore
  SharedProcess.invoke.mockResolvedValue(undefined)

  await Developer.showGpuInfo()

  expect(SharedProcess.invoke).toHaveBeenCalledTimes(1)
  expect(SharedProcess.invoke).toHaveBeenCalledWith('Developer.showGpuInfo')
})

test('getAllStates', async () => {
  // @ts-ignore
  Viewlet.getAllStates.mockImplementation(() => {
    return {
      Explorer: {
        state: {
          root: '/test',
        },
      },
    }
  })
  // @ts-ignore
  Download.downloadJson.mockImplementation(() => {})
  await Developer.downloadViewletState()
  expect(Download.downloadJson).toHaveBeenCalledTimes(1)
  expect(Download.downloadJson).toHaveBeenCalledWith({ Explorer: { state: { root: '/test' } } }, 'viewlets.json')
})
