import { expect, test } from '@jest/globals'
import * as ViewletProcessExplorerUnsupported from '../src/parts/ViewletProcessExplorerUnsupported/ViewletProcessExplorerUnsupported.ipc.js'
import * as VirtualDomElements from '../src/parts/VirtualDomElements/VirtualDomElements.js'

test('renders unsupported message', () => {
  const oldState = ViewletProcessExplorerUnsupported.create(7, 'process-explorer://', 1, 2, 3, 4)
  const newState = ViewletProcessExplorerUnsupported.loadContent(oldState)
  const command = ViewletProcessExplorerUnsupported.render[0].apply(oldState, newState)

  expect(command).toEqual([
    'Viewlet.setDom2',
    [
      {
        childCount: 1,
        className: 'ProcessExplorer',
        type: VirtualDomElements.Div,
      },
      {
        childCount: 1,
        className: 'ProcessExplorerMessage',
        type: VirtualDomElements.Div,
      },
      {
        childCount: 0,
        text: 'Process Explorer is not supported on web.',
        type: VirtualDomElements.Text,
      },
    ],
  ])
})
