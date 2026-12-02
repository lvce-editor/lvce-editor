import * as ExtensionManagementWorker from '../ExtensionManagementWorker/ExtensionManagementWorker.js'
import * as WorkspaceConnection from '../WorkspaceConnection/WorkspaceConnection.js'
import * as WorkspaceState from '../WorkspaceState/WorkspaceState.js'

const sameAuthority = (left, right) =>
  left.protocol === right.protocol && left.host === right.host && left.username === right.username && left.password === right.password

export const watch = async (options, onEvent) => {
  const root = new URL(options.roots[0])
  const fileRoots = options.roots.map((value) => {
    const uri = new URL(value)
    if (!sameAuthority(root, uri)) throw new Error('Remote watcher roots must belong to one server')
    const file = new URL('file:///')
    file.pathname = uri.pathname
    return file.href
  })
  const ssh = root.protocol === 'remote-ssh:'
  const workspaceUri = WorkspaceState.state.workspaceUri
  if (ssh && (!workspaceUri || !sameAuthority(root, new URL(workspaceUri)))) {
    throw new Error('Remote watcher roots must belong to the active SSH workspace host')
  }
  const url = ssh ? '' : await WorkspaceConnection.getWebSocketUrl('shared-process')
  if (!ssh && !url) throw new Error('Remote workspace is disconnected')
  const request = { id: 1, jsonrpc: '2.0', method: 'FileWatcher.watch', params: [1, { ...options, roots: fileRoots }] }
  return new Promise((resolve, reject) => {
    let disposed = false
    let ready = false
    let closeConnection = () => {}
    const dispose = () => {
      if (disposed) return
      disposed = true
      clearTimeout(timeout)
      closeConnection()
    }
    const fail = (error) => {
      if (disposed) return
      dispose()
      if (!ready) reject(error)
      else onEvent({ eventName: 'error', uri: '', error: { message: error.message } })
    }
    const disconnected = () => fail(new Error('Remote file watcher disconnected'))
    const timeout = setTimeout(() => fail(new Error('Remote file watcher did not become ready')), 30_000)
    const receive = (message) => {
      if (disposed) return
      if (message.id === 1) {
        if (message.error || message.result?.ok === false) {
          fail(new Error(message.error?.message || message.result.error?.message || 'Remote file watcher failed'))
          return
        }
        ready = true
        clearTimeout(timeout)
        resolve(dispose)
      } else if (message.method === 'FileWatcher.handleEvent') {
        const change = message.params?.[1]
        if (!change || typeof change.uri !== 'string') return
        if (!change.uri) {
          onEvent(change)
          return
        }
        const remoteUri = new URL(change.uri)
        if (remoteUri.protocol !== 'file:') return
        const mapped = new URL(root)
        mapped.pathname = remoteUri.pathname
        onEvent({ ...change, uri: mapped.href })
      }
    }
    try {
      if (ssh) {
        const { port1, port2 } = new MessageChannel()
        closeConnection = () => {
          port1.onmessage = null
          port1.onmessageerror = null
          port1.removeEventListener('close', disconnected)
          port1.close()
          port2.close()
        }
        port1.addEventListener('close', disconnected)
        port1.onmessageerror = disconnected
        port1.onmessage = (event) => {
          try {
            receive(event.data)
          } catch {
            disconnected()
          }
        }
        void ExtensionManagementWorker.invokeAndTransfer('Extensions.connectWorkspaceFileWatcher', workspaceUri, port2)
          .then(() => {
            if (!disposed) port1.postMessage(request)
          })
          .catch(fail)
      } else {
        const socket = new WebSocket(url)
        closeConnection = () => {
          socket.onopen = null
          socket.onmessage = null
          socket.onclose = null
          socket.onerror = null
          socket.close()
        }
        socket.onclose = disconnected
        socket.onerror = disconnected
        socket.onopen = () => socket.send(JSON.stringify(request))
        socket.onmessage = (event) => {
          try {
            receive(JSON.parse(event.data))
          } catch {
            disconnected()
          }
        }
      }
    } catch (error) {
      fail(error)
    }
  })
}
