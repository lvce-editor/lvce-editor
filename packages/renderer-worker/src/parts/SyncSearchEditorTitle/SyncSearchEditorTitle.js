import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as Command from '../Command/Command.js'

// Forwards a search editor's current title (for example `Search: clipboard`) to the
// main area tab that owns it. Tabs in another application are reached through that application.
export const syncSearchEditorTitle = async (state, worker, execute = Command.execute, getOwner = ApplicationRegistry.getOwner) => {
  const { isSearchEditor, uid } = state
  if (!isSearchEditor) {
    return
  }
  const title = await worker.invoke('TextSearch.getTitle', uid)
  if (typeof title !== 'string') {
    return
  }
  const applicationId = getOwner(uid)
  if (applicationId === undefined) {
    await execute('Main.handleEditorTitleChange', uid, title)
    return
  }
  await execute('Application.execute', applicationId, 'Main.handleEditorTitleChange', uid, title)
}
