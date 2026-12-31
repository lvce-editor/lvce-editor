import { beforeEach, expect, jest, test } from '@jest/globals'

const executeViewletCommand = jest.fn(async (..._args: readonly unknown[]) => {})
jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({ executeViewletCommand }))

const hydratePreferences = jest.fn()
const extensionManagementInvoke = jest.fn<(method: string, ...params: readonly unknown[]) => Promise<unknown>>(async () => undefined)
const problemsInvoke = jest.fn<(method: string, ...params: readonly unknown[]) => Promise<unknown>>(async () => ({
  errorCount: 0,
  hasEditor: false,
  problemCount: 0,
  warningCount: 0,
}))
const statusBarInvoke = jest.fn<(method: string, ...params: readonly unknown[]) => Promise<unknown>>(async () => undefined)
const reloadDynamicCss = jest.fn(async () => undefined)
const rendererInvoke = jest.fn<(method: string, ...params: readonly unknown[]) => Promise<unknown>>(async () => undefined)
const sourceControlInvoke = jest.fn<(method: string, ...params: readonly unknown[]) => Promise<unknown>>(async () => 0)

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke: rendererInvoke }))
jest.unstable_mockModule('../src/parts/SourceControlWorker/SourceControlWorker.js', () => ({ invoke: sourceControlInvoke }))

jest.unstable_mockModule('../src/parts/Preferences/Preferences.js', () => {
  return {
    get: jest.fn(),
    hydrate: hydratePreferences,
    update: jest.fn(),
  }
})

jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => {
  return {
    invoke: extensionManagementInvoke,
  }
})

jest.unstable_mockModule('../src/parts/ProblemsWorker/ProblemsWorker.ts', () => {
  return {
    invoke: problemsInvoke,
  }
})

jest.unstable_mockModule('../src/parts/StatusBarWorker/StatusBarWorker.js', () => {
  return {
    invoke: statusBarInvoke,
  }
})

jest.unstable_mockModule('../src/parts/ViewletManager/ViewletManager.js', () => {
  return {
    render: jest.fn((factory, renderedState, newState) => {
      // @ts-ignore
      return [[`render.${newState.uid}`]]
    }),
  }
})

jest.unstable_mockModule('../src/parts/ViewletManagerVisitor/ViewletManagerVisitor.js', () => ({
  reloadDynamicCss,
}))

const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')
const ViewletManager = await import('../src/parts/ViewletManager/ViewletManager.js')
const ViewletStates = await import('../src/parts/ViewletStates/ViewletStates.js')

beforeEach(() => {
  ViewletStates.reset()
  jest.clearAllMocks()
})

const createDeferred = () => {
  let resolve = () => {}
  const promise = new Promise((resolvePromise) => {
    resolve = () => resolvePromise(undefined)
  })
  return {
    promise,
    resolve,
  }
}

const createInstance = (uid, eventName, handler) => {
  const state = {
    uid,
  }
  return {
    factory: {
      Commands: {
        [eventName]: handler,
      },
    },
    moduleId: `Test${uid}`,
    renderedState: state,
    state,
  }
}

test('handleWorkspaceRefresh runs global event handlers in parallel', async () => {
  const calls: string[] = []
  const workspaceChanges = {
    deleted: ['/workspace/deleted.ts'],
  }
  const first = createDeferred()
  const second = createDeferred()
  ViewletStates.set(
    'first',
    createInstance(1, 'handleWorkspaceRefresh', async (state, receivedWorkspaceChanges) => {
      calls.push('first:start')
      expect(receivedWorkspaceChanges).toBe(workspaceChanges)
      await first.promise
      calls.push('first:end')
      return {
        ...state,
        refreshed: true,
      }
    }),
  )
  ViewletStates.set(
    'second',
    createInstance(2, 'handleWorkspaceRefresh', async (state, receivedWorkspaceChanges) => {
      calls.push('second:start')
      expect(receivedWorkspaceChanges).toBe(workspaceChanges)
      await second.promise
      calls.push('second:end')
      return {
        ...state,
        refreshed: true,
      }
    }),
  )

  const state = ViewletLayout.create(1)
  const resultPromise = ViewletLayout.handleWorkspaceRefresh(state, workspaceChanges)

  expect(calls).toEqual(['first:start', 'second:start'])

  second.resolve()
  await Promise.resolve()
  expect(calls).toEqual(['first:start', 'second:start', 'second:end'])

  first.resolve()
  const result = await resultPromise

  expect(calls).toEqual(['first:start', 'second:start', 'second:end', 'first:end'])
  expect(extensionManagementInvoke).toHaveBeenCalledWith('Extensions.handleFileChanges', workspaceChanges)
  expect(ViewletManager.render).toHaveBeenCalledTimes(2)
  expect(result).toEqual({
    commands: [['render.1'], ['render.2']],
    newState: {
      ...state,
    },
  })
})

test('handleColorThemeChanged forwards the color theme id to viewlets', async () => {
  const handler = jest.fn((state: { uid: number }, colorThemeId: string) => {
    return {
      ...state,
      colorThemeId,
    }
  })
  ViewletStates.set('extension-detail', createInstance(1, 'handleColorThemeChanged', handler))

  const state = ViewletLayout.create(1)
  const result = await ViewletLayout.handleColorThemeChanged(state, 'slime')

  expect(handler).toHaveBeenCalledWith({ uid: 1 }, 'slime')
  expect(ViewletManager.render).toHaveBeenCalledTimes(1)
  expect(result).toEqual({
    commands: [['render.1']],
    newState: {
      ...state,
    },
  })
})

test('handleActiveEditorChange forwards the active uri to loaded viewlets', async () => {
  const handler = jest.fn((state: { uid: number }, activeUri: string) => {
    return {
      ...state,
      activeUri,
    }
  })
  ViewletStates.set('problems', createInstance(1, 'handleActiveEditorChange', handler))

  const state = { ...ViewletLayout.create(1), statusBarVisible: true }
  const result = await ViewletLayout.handleActiveEditorChange(state, 'file:///test.ts')

  expect(handler).toHaveBeenCalledWith({ uid: 1 }, 'file:///test.ts')
  expect(statusBarInvoke).toHaveBeenCalledWith('StatusBar.handleEditorStatusVisibilityChanged', true)
  expect(ViewletManager.render).toHaveBeenCalledTimes(1)
  expect(result).toEqual({
    commands: [['render.1']],
    newState: {
      ...state,
    },
  })
})

test('handleActiveEditorChange hides editor status for non-text editors', async () => {
  const state = { ...ViewletLayout.create(1), statusBarVisible: true }

  await ViewletLayout.handleActiveEditorChange(state, 'file:///test.png', false)

  expect(statusBarInvoke).toHaveBeenCalledWith('StatusBar.handleEditorStatusVisibilityChanged', false)
})

test('handleActiveEditorChange updates the status bar without waiting for other viewlets', async () => {
  const pending = createDeferred()
  ViewletStates.set(
    'outline',
    createInstance(1, 'handleActiveEditorChange', async (state) => {
      await pending.promise
      return state
    }),
  )
  const state = { ...ViewletLayout.create(1), statusBarVisible: true }

  const resultPromise = ViewletLayout.handleActiveEditorChange(state, 'file:///test.webview', false)
  await Promise.resolve()

  expect(statusBarInvoke).toHaveBeenCalledWith('StatusBar.handleEditorStatusVisibilityChanged', false)
  pending.resolve()
  await resultPromise
})

test('handleActiveEditorChange ignores viewlets that are not loaded', async () => {
  const state = ViewletLayout.create(1)

  const result = await ViewletLayout.handleActiveEditorChange(state, 'file:///test.ts')

  expect(ViewletManager.render).not.toHaveBeenCalled()
  expect(result).toEqual({
    commands: [],
    newState: {
      ...state,
    },
  })
})

test('setUpdateProgress forwards progress to the status bar worker', async () => {
  const state = ViewletLayout.create(1)

  const result = await ViewletLayout.setUpdateProgress(state, 0.9)

  expect(statusBarInvoke).toHaveBeenCalledWith('StatusBar.handleUpdateProgress', 0.9)
  expect(result).toEqual({ commands: [], newState: state })
})

test('handleActiveEditorChange refreshes the problems summary for loaded viewlets', async () => {
  const summary = {
    errorCount: 2,
    hasEditor: true,
    problemCount: 5,
    warningCount: 1,
  }
  problemsInvoke.mockResolvedValueOnce(summary)
  const panelHandler = jest.fn((state: { uid: number }, receivedSummary) => ({
    ...state,
    summary: receivedSummary,
  }))
  const statusBarHandler = jest.fn((state: { uid: number }, receivedSummary) => ({
    ...state,
    summary: receivedSummary,
  }))
  ViewletStates.set('panel', createInstance(1, 'handleProblemsSummaryChange', panelHandler))
  ViewletStates.set('status-bar', createInstance(2, 'handleProblemsSummaryChange', statusBarHandler))

  const state = { ...ViewletLayout.create(1), statusBarVisible: true }
  const result = await ViewletLayout.handleActiveEditorChange(state, 'file:///test.ts')

  expect(problemsInvoke).toHaveBeenCalledWith('Problems.getProblemsSummary', 'file:///test.ts', undefined)
  expect(panelHandler).toHaveBeenCalledWith({ uid: 1 }, summary)
  expect(statusBarHandler).toHaveBeenCalledWith({ uid: 2 }, summary)
  expect(result).toEqual({
    commands: [['render.1'], ['render.2']],
    newState: {
      ...state,
    },
  })
})

test('handleActiveEditorChange clears the problems summary when the last editor closes', async () => {
  const summaryHandler = jest.fn((state: { uid: number }, receivedSummary) => ({
    ...state,
    summary: receivedSummary,
  }))
  ViewletStates.set('panel', createInstance(1, 'handleProblemsSummaryChange', summaryHandler))

  const state = ViewletLayout.create(1)
  const result = await ViewletLayout.handleActiveEditorChange(state, '')

  expect(problemsInvoke).not.toHaveBeenCalled()
  expect(summaryHandler).toHaveBeenCalledWith(
    { uid: 1 },
    {
      errorCount: 0,
      hasEditor: false,
      problemCount: 0,
      warningCount: 0,
    },
  )
  expect(result).toEqual({
    commands: [['render.1']],
    newState: {
      ...state,
    },
  })
})

test('handleDiagnosticsChange forwards the changed uri to loaded viewlets', async () => {
  const handler = jest.fn((state: { uid: number }, uri: string) => {
    return {
      ...state,
      refreshedUri: uri,
    }
  })
  ViewletStates.set('problems', createInstance(1, 'handleDiagnosticsChange', handler))

  const state = ViewletLayout.create(1)
  const result = await ViewletLayout.handleDiagnosticsChange(state, 'file:///test.ts')

  expect(handler).toHaveBeenCalledWith({ uid: 1 }, 'file:///test.ts')
  expect(ViewletManager.render).toHaveBeenCalledTimes(1)
  expect(result).toEqual({
    commands: [['render.1']],
    newState: {
      ...state,
    },
  })
})

test('handleDiagnosticsChange keeps the viewlet update when refreshing the problems summary fails', async () => {
  problemsInvoke.mockRejectedValueOnce(new Error('Failed to query problems'))
  const handler = jest.fn((state: { uid: number }, uri: string) => ({
    ...state,
    refreshedUri: uri,
  }))
  ViewletStates.set('problems', createInstance(1, 'handleDiagnosticsChange', handler))

  const state = ViewletLayout.create(1)
  const result = await ViewletLayout.handleDiagnosticsChange(state, 'file:///test.ts')

  expect(handler).toHaveBeenCalledWith({ uid: 1 }, 'file:///test.ts')
  expect(result).toEqual({
    commands: [['render.1']],
    newState: {
      ...state,
    },
  })
})

test('handleSettingsChanged hydrates preferences and updates viewlet state', async () => {
  const calls: string[] = []
  hydratePreferences.mockImplementation(async () => {
    calls.push('hydrate')
  })
  const handler = jest.fn((state: { uid: number }) => {
    calls.push('handleSettingsChanged')
    return {
      ...state,
      lineNumbers: false,
    }
  })
  ViewletStates.set('editor', createInstance(1, 'handleSettingsChanged', handler))

  const state = ViewletLayout.create(1)
  const result = await ViewletLayout.handleSettingsChanged(state)

  expect(calls).toEqual(['hydrate', 'handleSettingsChanged'])
  expect(reloadDynamicCss).toHaveBeenCalledTimes(1)
  expect(ViewletStates.getInstance('editor').state).toEqual({
    lineNumbers: false,
    uid: 1,
  })
  expect(result).toEqual({
    commands: [['render.1']],
    newState: {
      ...state,
    },
  })
})

test('source control progress notifies the view without refreshing workspace files', async () => {
  const progress = jest.fn(async (state: { uid: number }) => ({ ...state, progress: true }))
  ViewletStates.set('source-control', createInstance(1, 'handleSourceControlProgressChange', progress))
  const result = await ViewletLayout.handleSourceControlProgressChange(ViewletLayout.create(1))
  expect(progress).toHaveBeenCalledTimes(1)
  expect(result.commands).toEqual([['render.1']])
  expect(extensionManagementInvoke).not.toHaveBeenCalled()
})

test('extension refresh commits ready view updates before waiting for a provider badge query', async () => {
  const badgeStarted = Promise.withResolvers<void>()
  const badgeResult = Promise.withResolvers<number>()
  sourceControlInvoke.mockImplementationOnce(async () => {
    badgeStarted.resolve()
    return badgeResult.promise
  })
  const commits = [['Viewlet.commitPending', 5, 6]]
  const handler = jest.fn((state: { uid: number }) => ({ ...state, commands: commits }))
  ViewletStates.set('status-bar', createInstance(5, 'handleExtensionsChanged', handler))
  jest.mocked(ViewletManager.render).mockReturnValueOnce(commits)
  const state = { ...ViewletLayout.create(1), activityBarVisible: true }
  const refresh = ViewletLayout.handleExtensionsChanged(state)
  try {
    await badgeStarted.promise
    // Later direct renders of this view cannot pass the queued transaction until it commits.
    expect(rendererInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', commits)
  } finally {
    badgeResult.resolve(0)
    await refresh
  }
  expect(rendererInvoke).toHaveBeenCalledTimes(1)
  const result = await refresh
  expect(result.commands).not.toContainEqual(commits[0])
})

test('extension refresh passes the disabled contribution identity to global viewlets', async () => {
  const handler = jest.fn((state: { uid: number }, extensionId?: string, disabled?: boolean) => ({ ...state, disabled, extensionId }))
  ViewletStates.set('extension-view', createInstance(5, 'handleExtensionsChanged', handler))

  await ViewletLayout.handleExtensionsChanged(ViewletLayout.create(1), 'sample.extension', true)

  expect(handler).toHaveBeenCalledWith({ uid: 5 }, 'sample.extension', true)
})

test('workspace refresh does not wait for an extension file-change handler', async () => {
  extensionManagementInvoke.mockImplementationOnce(() => new Promise(() => {}))
  const state = ViewletLayout.create(1)
  const changes = { changed: ['memfs:///threejs/dist/main.js'] }
  const result = await ViewletLayout.handleWorkspaceRefresh(state, changes)
  expect(extensionManagementInvoke).toHaveBeenCalledWith('Extensions.handleFileChanges', changes)
  expect(result.newState).toBeDefined()
})

test('hidden status and panel views do not start workers on editor or diagnostic changes', async () => {
  const state = ViewletLayout.create(1)
  await ViewletLayout.handleActiveEditorChange(state, 'memfs:///demo/main.ts')
  await ViewletLayout.handleDiagnosticsChange(state, 'memfs:///demo/main.ts')
  expect(statusBarInvoke).not.toHaveBeenCalled()
  expect(problemsInvoke).not.toHaveBeenCalled()
})

test('hidden activity bar does not query source control badges', async () => {
  await ViewletLayout.refreshSourceControlBadgeCount(ViewletLayout.create(1))
  expect(sourceControlInvoke).not.toHaveBeenCalled()
})

test('refreshProblemsSummary queries the owning embedded application', async () => {
  const state = { ...ViewletLayout.create(1), applicationId: 'preview', statusBarVisible: true }
  await ViewletLayout.refreshProblemsSummary(state, 'memfs:///preview/example.txt')
  expect(problemsInvoke).toHaveBeenCalledWith('Problems.getProblemsSummary', 'memfs:///preview/example.txt', 'preview')
})

test('routes Explorer workspace refresh through its view command pipeline so worker renders are committed once', async () => {
  const handler = jest.fn(async (state: { uid: number }) => ({ ...state, refreshed: true }))
  const explorer = { ...createInstance(42, 'handleWorkspaceRefresh', handler), moduleId: 'Explorer' }
  ViewletStates.set('Explorer', explorer)
  const changes = { changed: ['remote-server://host/work/new.ts'] }
  const result = await ViewletLayout.handleWorkspaceRefresh(ViewletLayout.create(1), changes)
  expect(executeViewletCommand).toHaveBeenCalledWith(42, 'handleWorkspaceRefresh', changes)
  expect(handler).not.toHaveBeenCalled()
  expect(ViewletManager.render).not.toHaveBeenCalled()
  expect(result.commands).toEqual([])
})
