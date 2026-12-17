import { expect, test } from '@jest/globals'
import * as FirstWorkerEventType from '../src/parts/FirstWorkerEventType/FirstWorkerEventType.js'
import * as GetFirstWorkerEvent from '../src/parts/GetFirstWorkerEvent/GetFirstWorkerEvent.js'

class TestWorker {
  #onerror: any
  #onmessage: any

  constructor() {
    this.#onerror = undefined
    this.#onmessage = undefined
  }

  get onmessage() {
    return this.#onmessage
  }

  set onmessage(listener) {
    this.#onmessage = listener
  }

  set onerror(listener) {
    this.#onerror = listener
  }

  get onerror() {
    return this.#onerror
  }

  dispatchMessage(event) {
    if (this.#onmessage) {
      this.#onmessage(event)
    }
  }

  dispatchError(event) {
    if (this.#onerror) {
      this.#onerror(event)
    }
  }
}

test('getFirstWorkerEvent - message', async () => {
  const worker = new TestWorker()
  const promise = GetFirstWorkerEvent.getFirstWorkerEvent(worker)
  const event = {}
  worker.dispatchMessage(event)
  expect(await promise).toEqual({
    event,
    type: FirstWorkerEventType.Message,
  })
  expect(worker.onmessage).toBeNull()
  expect(worker.onerror).toBeNull()
})

test('getFirstWorkerEvent - error', async () => {
  const worker = new TestWorker()
  const promise = GetFirstWorkerEvent.getFirstWorkerEvent(worker)
  const event = {}
  worker.dispatchError(event)
  expect(await promise).toEqual({
    event,
    type: FirstWorkerEventType.Error,
  })
  expect(worker.onmessage).toBeNull()
  expect(worker.onerror).toBeNull()
})
