import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: jest.fn(),
  }
})

const Context = await import('../src/parts/Context/Context.js')
const ExtensionViewContext = await import('../src/parts/ExtensionViewContext/ExtensionViewContext.js')
const KeyBindingsState = await import('../src/parts/KeyBindingsState/KeyBindingsState.js')

const arrowUp = 14

beforeEach(() => {
  // The first matching keybinding wins, like the bindings of an extension that
  // lists the composer before its menus.
  KeyBindingsState.setKeyBindings('extensions', [
    { args: ['sample.composer.up'], command: 'ExtensionHost.executeCommand', key: arrowUp, when: 'sample.composerUp' },
    { args: ['sample.menu.up'], command: 'ExtensionHost.executeCommand', key: arrowUp, when: 'sample.menuFocus' },
  ])
})

test('a disposed view no longer captures keys of the view that replaced it', () => {
  ExtensionViewContext.handleViewLoaded(101)
  ExtensionViewContext.handleViewContextChange(101, 'sample.views.chat', { 'sample.composerUp': true })
  ExtensionViewContext.handleViewLoaded(102)
  ExtensionViewContext.handleViewContextChange(102, 'sample.views.chat', { 'sample.menuFocus': true })

  ExtensionViewContext.handleViewDisposed(101)

  expect(Context.get('sample.composerUp')).toBeUndefined()
  expect(KeyBindingsState.getKeyBinding(arrowUp)?.args).toEqual(['sample.menu.up'])

  ExtensionViewContext.handleViewDisposed(102)
})

test('a context that a disposed view reports late is ignored', () => {
  ExtensionViewContext.handleViewLoaded(201)
  ExtensionViewContext.handleViewDisposed(201)

  ExtensionViewContext.handleViewContextChange(201, 'sample.views.chat', { 'sample.composerUp': true })

  expect(Context.get('sample.composerUp')).toBeUndefined()
  expect(KeyBindingsState.getKeyBinding(arrowUp)).toBeUndefined()
})

test('a view that is loaded again with the same uid reports its context again', () => {
  ExtensionViewContext.handleViewLoaded(301)
  ExtensionViewContext.handleViewDisposed(301)
  ExtensionViewContext.handleViewLoaded(301)

  ExtensionViewContext.handleViewContextChange(301, 'sample.views.chat', { 'sample.menuFocus': true })

  expect(Context.get('sample.menuFocus')).toBe(true)
  expect(KeyBindingsState.getKeyBinding(arrowUp)?.args).toEqual(['sample.menu.up'])

  ExtensionViewContext.handleViewDisposed(301)
})
