import { expect, test } from '@jest/globals'
import * as AreEventListenersEqual from '../src/parts/AreEventListenersEqual/AreEventListenersEqual.ts'

test('same reference', () => {
  const listeners = [{ name: 'handleClick', params: ['handleClick', 'event.target.name'] }]
  expect(AreEventListenersEqual.areEventListenersEqual(listeners, listeners)).toBe(true)
})

test('structurally equal', () => {
  expect(
    AreEventListenersEqual.areEventListenersEqual(
      [{ name: 'handleClick', params: ['handleClick', 'event.target.name'], preventDefault: true }],
      [{ name: 'handleClick', params: ['handleClick', 'event.target.name'], preventDefault: true }],
    ),
  ).toBe(true)
})

test('different length', () => {
  expect(AreEventListenersEqual.areEventListenersEqual([{ name: 'a' }], [])).toBe(false)
})

test('different nested value', () => {
  expect(
    AreEventListenersEqual.areEventListenersEqual([{ name: 'a', params: ['a', 'event.button'] }], [{ name: 'a', params: ['a', 'event.clientX'] }]),
  ).toBe(false)
})

test('different keys', () => {
  expect(AreEventListenersEqual.areEventListenersEqual([{ name: 'a', passive: true }], [{ name: 'a', preventDefault: true }])).toBe(false)
})

test('array vs object', () => {
  expect(AreEventListenersEqual.areEventListenersEqual([[]], [{}])).toBe(false)
})
