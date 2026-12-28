import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as FindLoopbackPorts from '../FindLoopbackPorts/FindLoopbackPorts.ts'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as PortProvider from '../PortProvider/PortProvider.ts'
import * as Preferences from '../Preferences/Preferences.js'
import * as Viewlet from '../Viewlet/Viewlet.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'
import * as Workspace from '../Workspace/Workspace.js'

interface TerminalOutput {
  readonly decoder: TextDecoder
  // Ports are only requested once per terminal, since programs can print the same link many times.
  readonly ports: Set<number>
  pending: string
}

const settingId = 'ports.autoForward'

const terminals = new Map<number, TerminalOutput>()

// Ports forwarded by this module, which are released when the workspace changes.
const forwardedPorts = new Map<string, Set<number>>()

const isEnabled = (workspaceUri: string): boolean => {
  // Forwarding a port for a previous workspace would connect to its host again.
  return workspaceUri.startsWith('remote-ssh://') && workspaceUri === Workspace.state.workspaceUri && Preferences.get(settingId) === true
}

const getPortsViewUids = (): readonly number[] => {
  const uids = ViewletStates.getValues()
    .filter((instance) => instance.moduleId === ViewletModuleId.Ports)
    .map((instance) => instance.state.uid)
    .filter((uid) => ApplicationRegistry.getOwner(uid) === undefined)
  return [...new Set(uids)]
}

const showInPortsView = async (port: number, localPort: number): Promise<void> => {
  const item = {
    active: true,
    forwardedAddress: `localhost:${localPort}`,
    origin: 'Remote SSH',
    port,
    runningProcess: '',
  }
  await Promise.allSettled(getPortsViewUids().map((uid) => Viewlet.executeViewletCommand(uid, 'addPort', item)))
}

const getHost = (workspaceUri: string): string => {
  return workspaceUri.split('/', 3).join('/')
}

const releasePreviousWorkspaces = (): void => {
  const currentUri = Workspace.state.workspaceUri || ''
  for (const [workspaceUri, ports] of forwardedPorts) {
    if (workspaceUri === currentUri) {
      continue
    }
    forwardedPorts.delete(workspaceUri)
    // Leaving the host closes its connection and all forwarded ports. Another folder on the same host keeps them.
    // This runs in the background so that a slow host does not hold up the workspace change.
    if (getHost(workspaceUri) === getHost(currentUri)) {
      void Promise.allSettled([...ports].map((port) => PortProvider.releaseForwardedPort(workspaceUri, port)))
    }
  }
}

const forward = async (workspaceUri: string, port: number): Promise<number> => {
  GlobalEventBus.addListener('workspace.change', releasePreviousWorkspaces)
  const ports = forwardedPorts.get(workspaceUri) || new Set()
  forwardedPorts.set(workspaceUri, ports)
  ports.add(port)
  // Concurrent and repeated requests for the same port share one forward.
  const localPort = PortProvider.getLocalPort(await PortProvider.forwardPort(workspaceUri, port))
  // The user can stop the port or change the workspace while it is being forwarded.
  if (workspaceUri === Workspace.state.workspaceUri && !PortProvider.isStopped(workspaceUri, port)) {
    await showInPortsView(port, localPort)
  }
  return localPort
}

const forwardDetectedPort = async (workspaceUri: string, port: number): Promise<void> => {
  try {
    await forward(workspaceUri, port)
  } catch (error) {
    // Opening the link tries again and reports its error.
    console.warn(`Failed to forward port ${port}: ${error}`)
  }
}

export const handleTerminalData = (uid: number, workspaceUri: string, data: Uint8Array): void => {
  if (!isEnabled(workspaceUri)) {
    terminals.delete(uid)
    return
  }
  let output = terminals.get(uid)
  if (!output) {
    output = { decoder: new TextDecoder(), pending: '', ports: new Set() }
    terminals.set(uid, output)
  }
  const { pending, ports } = FindLoopbackPorts.findLoopbackPorts(output.pending + output.decoder.decode(data, { stream: true }))
  output.pending = pending
  for (const port of ports) {
    if (output.ports.has(port) || PortProvider.isStopped(workspaceUri, port)) {
      continue
    }
    output.ports.add(port)
    void forwardDetectedPort(workspaceUri, port)
  }
}

export const disposeTerminal = (uid: number): void => {
  terminals.delete(uid)
}

export const resolveUrl = async (workspaceUri: string, uri: string): Promise<string> => {
  if (!isEnabled(workspaceUri)) {
    return uri
  }
  const port = FindLoopbackPorts.getLoopbackPort(uri)
  if (port === undefined) {
    return uri
  }
  const url = new URL(uri)
  const localPort = await forward(workspaceUri, port)
  // The local end of the tunnel only listens on 127.0.0.1.
  if (url.hostname !== 'localhost') {
    url.hostname = '127.0.0.1'
  }
  url.port = `${localPort}`
  return url.href
}
