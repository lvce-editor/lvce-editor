import { beforeEach, expect, jest, test } from '@jest/globals'

const invoke = jest.fn<(...args: readonly any[]) => Promise<any>>()

jest.unstable_mockModule('../src/parts/SourceControlWorker/SourceControlWorker.js', () => ({ invoke }))

const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')
const Workspace = await import('../src/parts/Workspace/Workspace.js')

beforeEach(() => {
  invoke.mockReset()
  Workspace.state.workspacePath = '/first'
})

const createState = () => ({ ...ViewletLayout.create(1), activityBarVisible: true })

test('the source control badge shows the count of the workspace', async () => {
  invoke.mockResolvedValue(3)

  const { newState } = await ViewletLayout.refreshSourceControlBadgeCount(createState())

  expect(invoke.mock.calls[0].slice(0, 2)).toEqual(['SourceControl.getWorkspaceBadgeCount', '/first'])
  expect(ViewletLayout.getBadgeCounts(newState)).toEqual({ 'Source Control': 3 })
})

test('the source control badge ignores the count of a previous workspace', async () => {
  const count = Promise.withResolvers<number>()
  invoke.mockReturnValue(count.promise)
  const state = createState()

  const result = ViewletLayout.refreshSourceControlBadgeCount(state)
  Workspace.state.workspacePath = '/second'
  count.resolve(3)

  expect(await result).toEqual({ commands: [], newState: state })
})
