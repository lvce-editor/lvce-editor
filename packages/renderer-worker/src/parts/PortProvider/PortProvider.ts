import * as ExtensionManagementWorker from '../ExtensionManagementWorker/ExtensionManagementWorker.js'

const schemePattern = /^([a-z][a-z0-9+.-]*):/i

// Ports the user stopped, which must not be forwarded automatically again.
const stoppedPorts = new Set<string>()

const getPortKey = (workspaceUri: string, port: number): string => `${port} ${workspaceUri}`

export const isStopped = (workspaceUri: string, port: number): boolean => {
  return stoppedPorts.has(getPortKey(workspaceUri, port))
}

export const getLocalPort = (forwardedPort: unknown): number => {
  const localPort = (forwardedPort as { readonly localPort?: unknown } | undefined | null)?.localPort
  if (typeof localPort !== 'number' || !Number.isSafeInteger(localPort) || localPort < 1 || localPort > 65_535) {
    throw new Error('Remote SSH returned an invalid local forwarding port')
  }
  return localPort
}

export const getPorts = async (workspaceUri: string, applicationId?: string): Promise<readonly unknown[]> => {
  const scheme = schemePattern.exec(workspaceUri)?.[1].toLowerCase()
  if (!scheme) {
    return []
  }
  const args = [`onPorts:${scheme}`, 'ExtensionApi.providePorts', workspaceUri]
  const results =
    applicationId === undefined
      ? await ExtensionManagementWorker.invoke('Extensions.executeProvidersByEvent', ...args)
      : await ExtensionManagementWorker.invoke('Extensions.invokeForApplication', applicationId, 'Extensions.executeProvidersByEvent', ...args)
  return results.flat()
}

export const forwardPort = async (workspaceUri: string, port: number, applicationId?: string): Promise<unknown> => {
  if (!workspaceUri.startsWith('remote-ssh://')) {
    throw new Error('Port forwarding is only available in Remote SSH workspaces')
  }
  stoppedPorts.delete(getPortKey(workspaceUri, port))
  if (applicationId === undefined) {
    return ExtensionManagementWorker.invoke('Extensions.executeCommand', 'remote-ssh.forwardPort', workspaceUri, port)
  }
  return ExtensionManagementWorker.invoke(
    'Extensions.invokeForApplication',
    applicationId,
    'Extensions.executeCommand',
    'remote-ssh.forwardPort',
    workspaceUri,
    port,
  )
}

export const releaseForwardedPort = async (workspaceUri: string, port: number, applicationId?: string): Promise<void> => {
  if (!workspaceUri.startsWith('remote-ssh://')) {
    throw new Error('Port forwarding is only available in Remote SSH workspaces')
  }
  if (applicationId === undefined) {
    await ExtensionManagementWorker.invoke('Extensions.executeCommand', 'remote-ssh.stopForwardPort', workspaceUri, port)
    return
  }
  await ExtensionManagementWorker.invoke(
    'Extensions.invokeForApplication',
    applicationId,
    'Extensions.executeCommand',
    'remote-ssh.stopForwardPort',
    workspaceUri,
    port,
  )
}

export const stopForwardPort = async (workspaceUri: string, port: number, applicationId?: string): Promise<void> => {
  stoppedPorts.add(getPortKey(workspaceUri, port))
  await releaseForwardedPort(workspaceUri, port, applicationId)
}
