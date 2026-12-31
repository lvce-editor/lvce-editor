import { expect, test } from '@jest/globals'
import * as ApplyLatestChangeLast from '../src/parts/ApplyLatestChangeLast/ApplyLatestChangeLast.js'

const setup = () => {
  const calls: { name: string; finish: (applied: boolean) => void; fail: (error: Error) => void }[] = []
  const handleChange = ApplyLatestChangeLast.applyLatestChangeLast((name) => {
    const { promise, reject, resolve } = Promise.withResolvers<boolean>()
    calls.push({ fail: reject, finish: resolve, name })
    return promise
  })
  const getNames = () => calls.map((call) => call.name)
  return { calls, getNames, handleChange }
}

test('changes that finish in order are applied once', async () => {
  const { calls, getNames, handleChange } = setup()
  const first = handleChange('a')
  const second = handleChange('b')
  calls[0].finish(true)
  await first
  calls[1].finish(true)
  await second
  expect(getNames()).toEqual(['a', 'b'])
})

test('the latest change is applied again when an older one finishes after it', async () => {
  const { calls, getNames, handleChange } = setup()
  const first = handleChange('a')
  const second = handleChange('b')
  calls[1].finish(true)
  await second
  calls[0].finish(true)
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(getNames()).toEqual(['a', 'b', 'b'])
  calls[2].finish(true)
  await first
  expect(getNames()).toEqual(['a', 'b', 'b'])
})

test('nothing is repeated while the latest change is still in progress', async () => {
  const { calls, getNames, handleChange } = setup()
  const first = handleChange('a')
  const second = handleChange('b')
  const third = handleChange('c')
  calls[1].finish(true)
  await second
  calls[0].finish(true)
  await first
  calls[2].finish(true)
  await third
  expect(getNames()).toEqual(['a', 'b', 'c'])
})

test('an older change that applied nothing or failed is not repeated', async () => {
  const { calls, getNames, handleChange } = setup()
  const first = handleChange('a')
  const second = handleChange('b')
  const third = handleChange('c')
  calls[2].finish(true)
  await third
  calls[0].finish(false)
  await first
  calls[1].fail(new Error('oops'))
  await expect(second).rejects.toThrow(new Error('oops'))
  expect(getNames()).toEqual(['a', 'b', 'c'])
})
