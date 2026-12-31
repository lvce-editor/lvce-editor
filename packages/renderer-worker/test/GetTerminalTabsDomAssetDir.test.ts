/* eslint-disable jest/no-restricted-jest-methods -- Asset directory tests need an ESM module mock before importing the terminal DOM. */
import { expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/AssetDir/AssetDir.js', () => ({
  assetDir: '/e227df6',
}))

const GetTerminalsDom = await import('../src/parts/GetTerminalsDom/GetTerminalsDom.js')

test('terminal tab icons are loaded from the asset directory', () => {
  const dom = GetTerminalsDom.getTerminalsDom({
    childUids: [41, 42],
    height: 400,
    selectedIndex: 0,
    tabs: [
      { icon: 'terminal-bash', label: 'bash', uid: 41 },
      { icon: 'terminal', label: 'shell', uid: 42 },
    ],
    tabsWidth: 90,
    terminalTabsEnabled: true,
    width: 800,
    y: 20,
  })

  expect(dom).toContainEqual(expect.objectContaining({ className: 'TerminalTabIcon', maskImage: '/e227df6/icons/terminal-bash.svg' }))
  expect(dom).toContainEqual(expect.objectContaining({ className: 'TerminalTabIcon', maskImage: '/e227df6/icons/terminal.svg' }))
})
