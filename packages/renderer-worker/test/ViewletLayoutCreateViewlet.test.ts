import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/ViewletManager/ViewletManager.js', () => {
  return {
    load: jest.fn(async () => []),
  }
})

jest.unstable_mockModule('../src/parts/ViewletModule/ViewletModule.js', () => {
  return {
    load: jest.fn(async () => ({})),
  }
})

jest.unstable_mockModule('../src/parts/Id/Id.js', () => {
  return {
    create: jest.fn(() => 99),
  }
})

const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')
const ViewletManager = await import('../src/parts/ViewletManager/ViewletManager.js')
const ViewletModule = await import('../src/parts/ViewletModule/ViewletModule.js')

beforeEach(() => {
  jest.mocked(ViewletManager.load).mockReset()
  jest.mocked(ViewletManager.load).mockResolvedValue([])
  jest.mocked(ViewletModule.load).mockReset()
  jest.mocked(ViewletModule.load).mockResolvedValue({})
})

test('passes editor context to the created viewlet', async () => {
  const state = ViewletLayout.create(1)
  const bounds = { height: 600, width: 800, x: 0, y: 35 }
  const editorContext = {
    deferLoadContentLater: true,
    endColumnIndex: 17,
    endRowIndex: 42,
    startColumnIndex: 12,
    startRowIndex: 42,
  }

  await ViewletLayout.createViewlet(state, 'EditorText', 2, 3, bounds, 'file:///definition.ts', [editorContext])

  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      args: [editorContext],
      deferLoadContentLater: true,
      id: 'EditorText',
      uri: 'file:///definition.ts',
      uid: 2,
    }),
    false,
    true,
  )
})

test('does not create an actions root for editors without editor actions', async () => {
  const state = ViewletLayout.create(1)
  const bounds = { height: 600, width: 800, x: 0, y: 35 }

  const result = await ViewletLayout.createViewlet(state, 'EditorText', 2, 3, bounds, 'file:///a.ts')

  const viewlet: any = jest.mocked(ViewletManager.load).mock.calls[0][0]
  expect(viewlet.actionsUid).toBeUndefined()
  expect(viewlet.ownsActionsRoot).toBeUndefined()
  expect(viewlet.shouldRenderEvents).toBeUndefined()
  expect(result.commands).toEqual([])
})

test('creates an actions root for editors with editor actions', async () => {
  const state = ViewletLayout.create(1)
  const bounds = { height: 600, width: 800, x: 0, y: 35 }
  const actionsDom = [{ childCount: 0, type: 1 }]
  const eventListeners = [{ name: 'HandleClickAction', params: ['handleClickAction', 'event.target.name'] }]
  jest.mocked(ViewletModule.load).mockResolvedValue({ hasEditorActions: true })
  jest.mocked(ViewletManager.load).mockResolvedValue([
    ['Viewlet.registerEventListeners', 2, eventListeners, undefined],
    ['Viewlet.createFunctionalRoot', 'DiffView', 2, true],
    ['Viewlet.setDom2', 99, actionsDom],
  ])

  const result = await ViewletLayout.createViewlet(state, 'DiffView', 2, 3, bounds, 'diff://a<->b')

  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      actionsUid: 99,
      id: 'DiffView',
      ownsActionsRoot: true,
      shouldRenderEvents: false,
      uid: 2,
    }),
    false,
    true,
  )
  expect(result.commands).toEqual([
    ['Viewlet.registerEventListeners', 2, eventListeners, undefined],
    ['Viewlet.createFunctionalRoot', 'DiffView', 2, true],
    ['Viewlet.createFunctionalRoot', 'DiffView', 99, true],
    ['Viewlet.registerEventListeners', 99, eventListeners],
    ['Viewlet.setDom2', 99, actionsDom],
    ['Viewlet.setUid', 99, 2],
  ])
})

test('does not create an actions root when the editor module fails to load', async () => {
  const state = ViewletLayout.create(1)
  const bounds = { height: 600, width: 800, x: 0, y: 35 }
  jest.mocked(ViewletModule.load).mockRejectedValue(new Error('module not found'))

  await ViewletLayout.createViewlet(state, 'Unknown', 2, 3, bounds, 'unknown://')

  const viewlet: any = jest.mocked(ViewletManager.load).mock.calls[0][0]
  expect(viewlet.actionsUid).toBeUndefined()
})
