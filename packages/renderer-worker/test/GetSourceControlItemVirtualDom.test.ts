import { expect, test } from '@jest/globals'
import * as DirentType from '../src/parts/DirentType/DirentType.js'
import * as EmptySourceControlButtons from '../src/parts/EmptySourceControlButtons/EmptySourceControlButton.js'
import * as GetSourceControlItemVirtualDom from '../src/parts/GetSourceControlItemVirtualDom/GetSourceControlItemVirtualDom.js'
import * as VirtualDomElements from '../src/parts/VirtualDomElements/VirtualDomElements.js'

test('wraps the filename in a separate span', () => {
  const dom = GetSourceControlItemVirtualDom.getSourceControlItemVirtualDom({
    buttons: EmptySourceControlButtons.emptySourceControlButtons,
    decorationIcon: '/modified.svg',
    decorationIconTitle: 'Modified',
    decorationStrikeThrough: false,
    detail: 'src/',
    file: '/workspace/src/file.js',
    icon: '/file-icon.svg',
    label: 'file.js',
    posInSet: 1,
    setSize: 1,
    type: DirentType.File,
  })

  expect(dom.slice(2, 7)).toEqual([
    {
      childCount: 2,
      className: 'Label Grow',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 1,
      type: VirtualDomElements.Span,
    },
    {
      childCount: 0,
      text: 'file.js',
      type: VirtualDomElements.Text,
    },
    {
      childCount: 1,
      className: 'LabelDetail',
      type: VirtualDomElements.Span,
    },
    {
      childCount: 0,
      text: 'src/',
      type: VirtualDomElements.Text,
    },
  ])
})

test('does not render an empty file icon', () => {
  const dom = GetSourceControlItemVirtualDom.getSourceControlItemVirtualDom({
    buttons: EmptySourceControlButtons.emptySourceControlButtons,
    decorationIcon: '/modified.svg',
    decorationIconTitle: 'Modified',
    decorationStrikeThrough: false,
    detail: 'src/',
    file: '/workspace/src/file.js',
    icon: '',
    label: 'file.js',
    posInSet: 1,
    setSize: 1,
    type: DirentType.File,
  })

  expect(dom[0].childCount).toBe(2)
  expect(dom.some((node) => node.className === 'FileIcon')).toBe(false)
})
