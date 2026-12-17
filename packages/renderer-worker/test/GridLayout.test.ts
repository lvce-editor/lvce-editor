import { expect, test } from '@jest/globals'
import * as GridLayout from '../src/parts/GridLayout/GridLayout.js'

test.skip('empty', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([])
})

test.skip('side by side vertical', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 2,
      height: 100,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 100,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 100,
      width: 50,
      x: 0,
      y: 0,
    },
  ])
})

test.skip('side by side horizontal', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 2,
      height: 100,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      height: 50,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      height: 50,
      width: 100,
      x: 0,
      y: 50,
    },
  ])
})

test.skip('three items side by side vertically', () => {
  const x = 0
  const y = 0
  const width = 150
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 3,
      height: 100,
      width: 150,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 100,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 100,
      width: 50,
      x: 50,
      y: 0,
    },
    {
      childCount: 0,
      height: 100,
      width: 50,
      x: 100,
      y: 0,
    },
  ])
})

test.skip('three items side by side horizontally', () => {
  const x = 0
  const y = 0
  const width = 150
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 3,
      height: 150,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 100,
      x: 0,
      y: 50,
    },
    {
      childCount: 0,
      height: 50,
      width: 100,
      x: 0,
      y: 100,
    },
  ])
})

test.skip('2 x 1 left', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 2,
      height: 100,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 2,
      height: 100,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 0,
      y: 50,
    },
    {
      childCount: 0,
      height: 100,
      width: 50,
      x: 50,
      y: 0,
    },
  ])
})

test.skip('2 x 1 up', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 2,
      height: 100,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 2,
      height: 50,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 50,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 100,
      x: 0,
      y: 50,
    },
  ])
})

test.skip('2 x 1 right', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 2,
      height: 100,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 100,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 2,
      height: 100,
      width: 50,
      x: 50,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 50,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 50,
      y: 50,
    },
  ])
})

test.skip('2 x 1 bottom', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 2,
      height: 100,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 2,
      height: 50,
      width: 100,
      x: 0,
      y: 50,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 0,
      y: 50,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 50,
      y: 50,
    },
  ])
})

test.skip('2 x 2 left / right', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 2,
      height: 100,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 2,
      height: 100,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 0,
      y: 50,
    },
    {
      childCount: 2,
      height: 100,
      width: 50,
      x: 50,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 50,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 50,
      y: 50,
    },
  ])
})

test.skip('2 x 2 up / down', () => {
  const x = 0
  const y = 0
  const width = 100
  const height = 100
  expect(GridLayout.create(x, y, width, height)).toEqual([
    {
      childCount: 2,
      height: 100,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 2,
      height: 50,
      width: 100,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 0,
      y: 0,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 50,
      y: 0,
    },
    {
      childCount: 2,
      height: 50,
      width: 100,
      x: 0,
      y: 50,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 0,
      y: 50,
    },
    {
      childCount: 0,
      height: 50,
      width: 50,
      x: 50,
      y: 50,
    },
  ])
})
