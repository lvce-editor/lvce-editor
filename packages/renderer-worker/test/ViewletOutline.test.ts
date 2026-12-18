import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/OutlineViewWorker/OutlineViewWorker.ts', () => ({
  invoke: jest.fn(async (command) => {
    if (command === 'Outline.diff2' || command === 'Outline.render2') {
      return []
    }
    if (command === 'Outline.getCommandIds') {
      return ['collapseAll', 'handleActiveEditorChange', 'refresh']
    }
    if (command === 'Outline.renderActions') {
      return []
    }
    return undefined
  }),
}))

jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => ({
  getPlatform: jest.fn(() => 2),
}))

jest.unstable_mockModule('../src/parts/AssetDir/AssetDir.js', () => ({
  assetDir: '/test-assets',
}))

const OutlineViewWorker = await import('../src/parts/OutlineViewWorker/OutlineViewWorker.ts')
const ViewletOutline = await import('../src/parts/ViewletOutline/ViewletOutline.ipc.ts')

beforeEach(() => {
  jest.clearAllMocks()
})

test('outline view uses tree, chevron, icon and outline styles', () => {
  expect(ViewletOutline.name).toBe('Outline')
  expect(ViewletOutline.renderActions).toBeDefined()
  expect(ViewletOutline.Css).toEqual([
    '/css/parts/Chevron.css',
    '/css/parts/MaskIcon.css',
    '/css/parts/TreeItem.css',
    '/css/parts/ViewletOutline.css',
  ])
})

test('loads the outline view with platform and assets', async () => {
  const state = ViewletOutline.create(1, 'Outline', 10, 20, 300, 600)

  await ViewletOutline.loadContent(state, { collapsedKeys: ['0:Foo'] })

  expect(OutlineViewWorker.invoke).toHaveBeenCalledWith('Outline.create', 1, 'Outline', 10, 20, 300, 600, 2, '/test-assets', undefined)
  expect(OutlineViewWorker.invoke).toHaveBeenCalledWith('Outline.loadContent', 1, { collapsedKeys: ['0:Foo'] })
  expect(OutlineViewWorker.invoke).toHaveBeenCalledWith('Outline.diff2', 1)
  expect(OutlineViewWorker.invoke).toHaveBeenCalledWith('Outline.render2', 1, [])
  expect(OutlineViewWorker.invoke).toHaveBeenCalledWith('Outline.renderActions', 1)
})

test('forwards active editor changes to the outline worker', async () => {
  const commands = await ViewletOutline.getCommands()

  expect(Object.keys(commands)).toEqual(expect.arrayContaining(['collapseAll', 'handleActiveEditorChange', 'refresh']))
})
