import { expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/Origin/Origin.js', () => ({
  origin: 'lvce-oss://-',
}))

const ViewletLayoutMenuEntries = await import('../src/parts/ViewletLayout/ViewletLayoutMenuEntries.js')

test('getQuickPickMenuEntries includes chat commands', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toEqual(
    expect.arrayContaining([
      {
        id: 'Layout.signIn',
        label: 'Account: Sign In',
        aliases: ['Sign In', 'Log In', 'Account Login'],
      },
      {
        id: 'Layout.signOut',
        label: 'Account: Sign Out',
        aliases: ['Sign Out', 'Log Out', 'Account Logout'],
      },
      {
        id: 'Layout.openChat',
        label: 'Layout: Open Chat',
        aliases: ['Show Chat'],
      },
      {
        id: 'Layout.closeChat',
        label: 'Layout: Close Chat',
        aliases: ['Hide Chat'],
      },
    ]),
  )
})

test('getQuickPickMenuEntries includes the accounts view command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()
  const entry = entries.find((item) => item.label === 'Accounts: Show Accounts')
  expect(entry).toMatchObject({
    id: 'Main.openUri',
    label: 'Accounts: Show Accounts',
    aliases: ['Account', 'Accounts'],
  })
  expect(entry?.args).toEqual(['accounts:///1'])
  expect(entries.some((item) => item.label === 'Account: Sign In')).toBe(true)
  expect(entries.some((item) => item.label === 'Account: Sign Out')).toBe(true)
})

test('getQuickPickMenuEntries includes reset view locations command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Layout.resetViewLocations',
    label: 'Layout: Reset View Locations',
    aliases: ['View: Reset View Locations'],
  })
})

test('getQuickPickMenuEntries includes toggle menu bar command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Layout.toggleMenuBar',
    label: 'View: Toggle Menu Bar',
  })
})

test('getQuickPickMenuEntries includes executable keybindings commands', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toEqual(
    expect.arrayContaining([
      {
        id: 'Preferences.openKeyBindingsJson',
        aliases: ['Open User Key Bindings', 'Keyboard Shortcuts', 'Key Bindings'],
        label: 'Preferences: Open Keyboard Shortcuts (JSON)',
      },
      {
        id: 'Main.openKeyBindings',
        label: 'Preferences: Open Default Key Bindings',
        aliases: ['Set Key Bindings', 'Key Map', 'Key Mapping'],
      },
    ]),
  )
})

test('getQuickPickMenuEntries includes preview orientation command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Layout.togglePreviewOrientation',
    label: 'Preview: Toggle Orientation',
    aliases: ['Toggle Preview Orientation', 'Stack Preview Areas'],
  })
})

test('getQuickPickMenuEntries includes GPU info command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Developer.showGpuInfo',
    label: 'Developer: Show GPU Info',
  })
})

test('getQuickPickMenuEntries includes running extensions command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Main.openUri',
    label: 'Developer: Show Running Extensions',
    args: ['running-extensions://'],
  })
})

test('getQuickPickMenuEntries includes workers view command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Main.openUri',
    label: 'Developer: Open Workers View',
    args: ['workers:///1'],
  })
})

test('getQuickPickMenuEntries includes secrets command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Main.openUri',
    label: 'Preferences: Open Secrets',
    args: ['secrets://'],
    aliases: ['Manage Secrets'],
  })
})

test('getQuickPickMenuEntries includes extension management worker latency command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Developer.measureExtensionManagementWorkerLatency',
    label: 'Developer: Measure Extension Management Worker Latency',
  })
})

test('getQuickPickMenuEntries includes simple browser preview command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Layout.showPreview',
    label: 'Simple Browser: Open in Preview Area',
    args: ['simple-browser://'],
  })
})

test('getQuickPickMenuEntries includes simple browser history command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'SimpleBrowser.openHistory',
    label: 'Simple Browser: Open History',
    aliases: ['Open Browser History'],
  })
})

test('getQuickPickMenuEntries includes Firefox cookie import command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Main.openUri',
    label: 'Simple Browser: Import Cookies from Firefox',
    args: ['cookie-import-view:///'],
    aliases: ['Open Cookie Importer'],
  })
})

test('getQuickPickMenuEntries includes close all editors command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Main.closeAllEditors',
    label: 'Main: Close all Editors',
  })
})

test('getQuickPickMenuEntries includes executable open recent command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'QuickPick.showRecent',
    label: 'File: Open Recent',
  })
})

test('getQuickPickMenuEntries includes the outline view command', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()
  const entry = entries.find((item) => item.label === 'View: Show Outline')
  expect(entry).toEqual({
    id: 'Layout.openSideBarViewlet',
    label: 'View: Show Outline',
    args: ['Outline', true],
    aliases: ['Outline', 'Focus: Outline', 'Document Symbols'],
  })
})

test('getQuickPickMenuEntries includes toggle simple browser full width command with hide left part label', async () => {
  const entries = await ViewletLayoutMenuEntries.getQuickPickMenuEntries()

  expect(entries).toContainEqual({
    id: 'Layout.toggleSimpleBrowserFullWidth',
    label: 'Simple Browser: Toggle Full Width (Hide Left Part)',
  })
})
