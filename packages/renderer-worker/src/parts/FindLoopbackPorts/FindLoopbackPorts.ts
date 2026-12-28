const loopbackHosts = new Set(['0.0.0.0', '127.0.0.1', '[::1]', 'localhost'])

// Programs style parts of a link, for example Vite prints the port in bold.
// eslint-disable-next-line no-control-regex
const controlSequenceRegex = /\u001B\[[\d:;<=>?]*[ -/]*[@-~]/g

// Requires a character after the port, since the remaining digits can follow in the next chunk.
const loopbackUrlRegex = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):(\d{1,5})(?=\D)/gi

const maxPendingLength = 256

const isValidPort = (port: number): boolean => {
  return port >= 1 && port <= 65_535
}

const getPending = (text: string): string => {
  const lineStart = Math.max(text.lastIndexOf('\n'), text.lastIndexOf('\r')) + 1
  return text.slice(Math.max(lineStart, text.length - maxPendingLength))
}

export const findLoopbackPorts = (text: string): { readonly pending: string; readonly ports: readonly number[] } => {
  const plainText = text.includes('://') ? text.replaceAll(controlSequenceRegex, '') : ''
  const ports = [...plainText.matchAll(loopbackUrlRegex)].map((match) => Number(match[1])).filter(isValidPort)
  return {
    pending: getPending(text),
    ports: [...new Set(ports)],
  }
}

export const getLoopbackPort = (uri: string): number | undefined => {
  const url = new URL(uri)
  if (!loopbackHosts.has(url.hostname)) {
    return undefined
  }
  const defaultPort = url.protocol === 'https:' ? 443 : 80
  return url.port ? Number(url.port) : defaultPort
}
