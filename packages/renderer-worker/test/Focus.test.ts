import { expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: jest.fn(),
  }
})

const Context = await import('../src/parts/Context/Context.js')
const ExtensionViewContext = await import('../src/parts/ExtensionViewContext/ExtensionViewContext.js')
const Focus = await import('../src/parts/Focus/Focus.js')
const FocusState = await import('../src/parts/FocusState/FocusState.js')
const KeyBindingsState = await import('../src/parts/KeyBindingsState/KeyBindingsState.js')
const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')
const WhenExpression = await import('../src/parts/WhenExpression/WhenExpression.js')

test('setFocus preserves extension view context keybindings', () => {
  const keyBindings = [
    {
      command: 'ExtensionHost.executeCommand',
      key: 3,
      when: 'chat2.composerFocus',
    },
  ]
  KeyBindingsState.setKeyBindings('extensions', keyBindings)
  ExtensionViewContext.handleViewContextChange(1, 'chat2.views.chat', {
    'chat2.composerFocus': true,
  })

  Focus.setFocus(WhenExpression.FocusExplorer)

  expect(Context.get('chat2.composerFocus')).toBe(true)
  expect(RendererProcess.invoke).toHaveBeenLastCalledWith('KeyBindings.setIdentifiers', new Uint32Array([3]))

  ExtensionViewContext.handleViewContextChange(1, 'chat2.views.chat', {
    'chat2.composerFocus': false,
  })

  expect(Context.get('chat2.composerFocus')).toBeUndefined()
  expect(RendererProcess.invoke).toHaveBeenLastCalledWith('KeyBindings.setIdentifiers', new Uint32Array())
})

test('clearFocus removes the current focus keyboard context', () => {
  KeyBindingsState.setKeyBindings('activity-bar-test', [
    {
      command: 'ActivityBar.selectCurrent',
      key: 9,
      when: WhenExpression.FocusActivityBar,
    },
  ])
  Focus.setFocus(WhenExpression.FocusActivityBar)

  Focus.clearFocus(WhenExpression.FocusActivityBar)

  expect(FocusState.get()).toBe(WhenExpression.Empty)
  expect(Context.get(WhenExpression.FocusActivityBar)).toBeUndefined()
  expect(RendererProcess.invoke).toHaveBeenLastCalledWith('KeyBindings.setIdentifiers', new Uint32Array())
})

test('clearFocus preserves a newer focus keyboard context', () => {
  Focus.setFocus(WhenExpression.FocusActivityBar)
  Focus.setFocus(WhenExpression.FocusExplorer)

  Focus.clearFocus(WhenExpression.FocusActivityBar)

  expect(FocusState.get()).toBe(WhenExpression.FocusExplorer)
  expect(Context.get(WhenExpression.FocusExplorer)).toBe(true)
})

test('leaveMenuFocus restores the focus context from before the menu', () => {
  KeyBindingsState.setKeyBindings('menu-focus-test', [
    {
      command: 'Menu.focusNext',
      key: 18,
      when: WhenExpression.FocusMenu,
    },
    {
      command: 'Search.focusNext',
      key: 22,
      when: WhenExpression.FocusSearchResults,
    },
  ])
  Focus.setFocus(WhenExpression.FocusSearchInput, WhenExpression.FocusSearchResults)
  Focus.setFocus(WhenExpression.FocusMenu)
  Focus.setFocus(WhenExpression.FocusMenu)
  expect(RendererProcess.invoke).toHaveBeenLastCalledWith('KeyBindings.setIdentifiers', new Uint32Array([18]))

  Focus.leaveMenuFocus(true)

  expect(FocusState.get()).toBe(WhenExpression.FocusSearchInput)
  expect(Context.get(WhenExpression.FocusMenu)).toBeUndefined()
  expect(Context.get(WhenExpression.FocusSearchInput)).toBe(true)
  expect(Context.get(WhenExpression.FocusSearchResults)).toBe(true)
  expect(RendererProcess.invoke).toHaveBeenLastCalledWith('KeyBindings.setIdentifiers', new Uint32Array([22]))
})

test('leaveMenuFocus uses the current extension view contexts', () => {
  ExtensionViewContext.handleViewContextChange(1, 'test.view', { 'test.old': true })
  Focus.setFocus(WhenExpression.FocusExplorer)
  Focus.setFocus(WhenExpression.FocusMenu)
  ExtensionViewContext.handleViewContextChange(1, 'test.view', { 'test.new': true })

  Focus.leaveMenuFocus(true)

  expect(Context.get('test.old')).toBeUndefined()
  expect(Context.get('test.new')).toBe(true)
  expect(Context.get(WhenExpression.FocusExplorer)).toBe(true)
  ExtensionViewContext.handleViewContextChange(1, 'test.view', {})
})

test('leaveMenuFocus clears the menu context when the focus is not restored', () => {
  Focus.setFocus(WhenExpression.FocusExplorer)
  Focus.setFocus(WhenExpression.FocusMenu)

  Focus.leaveMenuFocus(false)

  expect(FocusState.get()).toBe(WhenExpression.Empty)
  expect(Context.get(WhenExpression.FocusMenu)).toBeUndefined()
  expect(Context.get(WhenExpression.FocusExplorer)).toBeUndefined()
})

test('leaveMenuFocus preserves a newer focus context', () => {
  Focus.setFocus(WhenExpression.FocusExplorer)
  Focus.setFocus(WhenExpression.FocusMenu)
  Focus.setFocus(WhenExpression.FocusEditorText)

  Focus.leaveMenuFocus(true)

  expect(FocusState.get()).toBe(WhenExpression.FocusEditorText)
  expect(Context.get(WhenExpression.FocusEditorText)).toBe(true)
})
