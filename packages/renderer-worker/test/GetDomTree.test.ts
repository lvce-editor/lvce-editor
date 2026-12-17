import { expect, test } from '@jest/globals'
import * as GetDomTree from '../src/parts/GetDomTree/GetDomTree.js'
import * as VirtualDomElements from '../src/parts/VirtualDomElements/VirtualDomElements.js'

test('empty', () => {
  const dom = []
  expect(GetDomTree.getDomTree(dom)).toEqual({
    children: [],
    type: 'root',
  })
})

test('single element', () => {
  const dom = [
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
  ]
  expect(GetDomTree.getDomTree(dom)).toEqual({
    children: [
      {
        childCount: 0,
        children: [],
        type: VirtualDomElements.Div,
      },
    ],
    type: 'root',
  })
})

test.skip('two elements', () => {
  const dom = [
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
  ]
  expect(GetDomTree.getDomTree(dom)).toEqual({
    children: [
      {
        childCount: 0,
        type: VirtualDomElements.Div,
      },
      {
        childCount: 0,
        type: VirtualDomElements.Div,
      },
    ],
    type: 'root',
  })
})

test('one child element', () => {
  const dom = [
    {
      childCount: 1,
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
  ]
  expect(GetDomTree.getDomTree(dom)).toEqual({
    children: [
      {
        childCount: 1,
        children: [
          {
            childCount: 0,
            children: [],
            type: VirtualDomElements.Div,
          },
        ],
        type: VirtualDomElements.Div,
      },
    ],
    type: 'root',
  })
})

test('one child elements', () => {
  const dom = [
    {
      childCount: 2,
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
  ]
  expect(GetDomTree.getDomTree(dom)).toEqual({
    children: [
      {
        childCount: 2,
        children: [
          {
            childCount: 0,
            children: [],
            type: VirtualDomElements.Div,
          },
          {
            childCount: 0,
            children: [],
            type: VirtualDomElements.Div,
          },
        ],
        type: VirtualDomElements.Div,
      },
    ],
    type: 'root',
  })
})

test('one grandchild element', () => {
  const dom = [
    {
      childCount: 1,
      type: VirtualDomElements.Div,
    },
    {
      childCount: 1,
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
  ]
  expect(GetDomTree.getDomTree(dom)).toEqual({
    children: [
      {
        childCount: 1,
        children: [
          {
            childCount: 1,
            children: [
              {
                childCount: 0,
                children: [],
                type: VirtualDomElements.Div,
              },
            ],
            type: VirtualDomElements.Div,
          },
        ],
        type: VirtualDomElements.Div,
      },
    ],
    type: 'root',
  })
})

test('scrollable list', () => {
  const dom = [
    {
      childCount: 2,
      className: 'List',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      className: 'ListItems',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 1,
      className: 'ScrollBar',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      className: 'ScrollBarThumb',
      type: VirtualDomElements.Div,
    },
  ]
  expect(GetDomTree.getDomTree(dom)).toEqual({
    children: [
      {
        childCount: 2,
        children: [
          {
            childCount: 0,
            children: [],
            className: 'ListItems',
            type: VirtualDomElements.Div,
          },
          {
            childCount: 1,
            children: [
              {
                childCount: 0,
                children: [],
                className: 'ScrollBarThumb',
                type: VirtualDomElements.Div,
              },
            ],
            className: 'ScrollBar',
            type: VirtualDomElements.Div,
          },
        ],
        className: 'List',
        type: VirtualDomElements.Div,
      },
    ],
    type: 'root',
  })
})
