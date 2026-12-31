import * as Command from '../Command/Command.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

interface Tab {
  readonly editorUid?: number
}

interface Group {
  readonly tabs?: readonly Tab[]
}

const executeMain = (applicationId: string | undefined, command: string, ...args: readonly unknown[]): Promise<unknown> => {
  return applicationId === undefined ? Command.execute(command, ...args) : Command.execute('Application.execute', applicationId, command, ...args)
}

// Main.reopenEditorWith acts on the active tab. A button that is pressed with the keyboard
// does not activate its editor group, so select the tab that contains the editor first.
const selectTab = async (editorUid: number, applicationId: string | undefined): Promise<boolean> => {
  const mainInstance = ViewletStates.getInstance('Main', applicationId)
  const mainState = await mainInstance?.factory.getComponentState?.(mainInstance.state)
  const groups: readonly Group[] = mainState?.layout?.groups || []
  for (const [groupIndex, group] of groups.entries()) {
    const tabIndex = (group.tabs || []).findIndex((tab) => tab.editorUid === editorUid)
    if (tabIndex !== -1) {
      await executeMain(applicationId, 'Main.selectTab', groupIndex, tabIndex)
      return true
    }
  }
  return false
}

export const reopenWithTextEditor = async (editorUid: number, applicationId?: string): Promise<void> => {
  if (await selectTab(editorUid, applicationId)) {
    await executeMain(applicationId, 'Main.reopenEditorWith', 'editor')
  }
}
