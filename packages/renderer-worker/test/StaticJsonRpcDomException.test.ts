import { expect, test } from '@jest/globals'
import * as JsonRpc from '../../../static/js/lvce-editor-json-rpc.js'

const errorResponse = (id: number, error: Error): any =>
  JsonRpc.getErrorResponse(
    { id },
    error,
    (error) => error,
    () => {},
  )

test('bundled JSON RPC restores a DOMException with getter-only code and name', async () => {
  const message = "Failed to set a named property 'build-status' on 'DOMStringMap': 'build-status' is not a valid property name."
  const ipc = {
    send(request): void {
      JsonRpc.resolve(request.id, errorResponse(request.id, new DOMException(message, 'SyntaxError')))
    },
  }
  const promise = JsonRpc.invoke(ipc, 'Viewlet.sendMultiple', [])
  await expect(promise).rejects.toBeInstanceOf(DOMException)
  await expect(promise).rejects.toMatchObject({ code: 12, message, name: 'SyntaxError' })
})
