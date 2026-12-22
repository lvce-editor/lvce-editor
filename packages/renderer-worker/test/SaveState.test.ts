import { beforeEach, expect, jest, test } from '@jest/globals'

const getInstance = jest.fn<() => any>(() => ({ factory: {}, state: {} }))

jest.unstable_mockModule('../src/parts/InstanceStorage/InstanceStorage.js', () => ({
  getJson: jest.fn(async () => undefined),
  getJsonItems: jest.fn(async () => []),
  setJsonObjects: jest.fn(async () => {}),
}))

jest.unstable_mockModule('../src/parts/SerializeViewlet/SerializeViewlet.js', () => ({
  serializeInstance: jest.fn(async () => ({ value: 1 })),
}))

jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => ({
  getInstance,
}))

jest.unstable_mockModule('../src/parts/Workspace/Workspace.js', () => ({
  getChangeEventId: jest.fn(() => 1),
  getWorkspaceUri: jest.fn(() => 'file:///workspace'),
  isTest: jest.fn(() => false),
}))

const InstanceStorage = await import('../src/parts/InstanceStorage/InstanceStorage.js')
const SerializeViewlet = await import('../src/parts/SerializeViewlet/SerializeViewlet.js')
const SaveState = await import('../src/parts/SaveState/SaveState.js')
const SaveStateIpc = await import('../src/parts/SaveState/SaveState.ipc.js')

beforeEach(() => {
  jest.clearAllMocks()
  getInstance.mockReturnValue({ factory: {}, state: {} })
})

test('saves viewlet state under the current workspace key', async () => {
  await SaveState.saveViewletState('Explorer')

  expect(InstanceStorage.setJsonObjects).toHaveBeenCalledWith({ 'viewlet:file:///workspace:Explorer': { value: 1 } })
})

test('saves viewlet state under its instance storage key', async () => {
  getInstance.mockReturnValue({
    factory: {
      getStorageKey: (state: { uri: string }) => `Editor:${state.uri}`,
    },
    state: {
      uri: 'file:///workspace/file.txt',
    },
  })

  await SaveState.saveViewletState(7)

  expect(InstanceStorage.setJsonObjects).toHaveBeenCalledWith({ 'viewlet:file:///workspace:Editor:file:///workspace/file.txt': { value: 1 } })
})

test('saves layout state under its global key', async () => {
  await SaveState.saveViewletState('Layout')

  expect(InstanceStorage.setJsonObjects).toHaveBeenCalledWith({ Layout: { value: 1 } })
})

test('saves an instance under a different storage id', async () => {
  await SaveState.saveViewletStateWithStorageId(7, 'SimpleBrowser')

  expect(InstanceStorage.setJsonObjects).toHaveBeenCalledWith({ 'viewlet:file:///workspace:SimpleBrowser': { value: 1 } })
})

test('exposes workspace-scoped instance saving over renderer rpc', async () => {
  await SaveStateIpc.Commands.saveViewletStateWithStorageId(7, 'Problems')

  expect(InstanceStorage.setJsonObjects).toHaveBeenCalledWith({ 'viewlet:file:///workspace:Problems': { value: 1 } })
})

test('loads viewlet state from the current workspace key', async () => {
  await SaveState.getSavedViewletState('Main')

  expect(InstanceStorage.getJson).toHaveBeenCalledWith('viewlet:file:///workspace:Main')
})

test('saves a view and its children with one message', async () => {
  getInstance.mockImplementation(((id: string) => ({
    factory: id === 'SideBar' ? { saveChildState: () => ['Explorer'] } : {},
    state: {},
  })) as any)

  await SaveState.saveViewletState('SideBar')

  expect(InstanceStorage.setJsonObjects).toHaveBeenCalledTimes(1)
  expect(InstanceStorage.setJsonObjects).toHaveBeenCalledWith({
    'viewlet:file:///workspace:Explorer': { value: 1 },
    'viewlet:file:///workspace:SideBar': { value: 1 },
  })
})

test('saves the other states when a child cannot be serialized', async () => {
  getInstance.mockImplementation(((id: string) => ({
    factory: id === 'SideBar' ? { saveChildState: () => ['Explorer', 'Search'] } : {},
    id,
    state: {},
  })) as any)
  jest.mocked(SerializeViewlet.serializeInstance).mockImplementation(async (instance: any) => {
    if (instance.id === 'Explorer') {
      throw new Error('oops')
    }
    return { value: 1 }
  })

  await expect(SaveState.saveViewletState('SideBar')).rejects.toThrow('oops')

  expect(InstanceStorage.setJsonObjects).toHaveBeenCalledWith({
    'viewlet:file:///workspace:Search': { value: 1 },
    'viewlet:file:///workspace:SideBar': { value: 1 },
  })
})
