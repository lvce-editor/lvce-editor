import { expect, test } from '@jest/globals'
import * as ViewletFileWatcherExplorerUnsupported from '../src/parts/ViewletFileWatcherExplorerUnsupported/ViewletFileWatcherExplorerUnsupported.ipc.js'
import * as VirtualDomElements from '../src/parts/VirtualDomElements/VirtualDomElements.js'

test('renders unsupported message', () => {
  const oldState = ViewletFileWatcherExplorerUnsupported.create(7, 'file-watcher-explorer://', 1, 2, 3, 4)
  const newState = ViewletFileWatcherExplorerUnsupported.loadContent(oldState)
  const command = ViewletFileWatcherExplorerUnsupported.render[0].apply(oldState, newState)

  expect(command).toEqual([
    'Viewlet.setDom2',
    [
      {
        childCount: 1,
        className: 'FileWatcherExplorer',
        type: VirtualDomElements.Div,
      },
      {
        childCount: 1,
        className: 'FileWatcherExplorerMessage',
        type: VirtualDomElements.Div,
      },
      {
        childCount: 0,
        text: 'File Watcher Explorer is not supported on web.',
        type: VirtualDomElements.Text,
      },
    ],
  ])
})
