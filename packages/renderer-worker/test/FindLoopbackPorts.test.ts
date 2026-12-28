import { expect, test } from '@jest/globals'
import { findLoopbackPorts, getLoopbackPort } from '../src/parts/FindLoopbackPorts/FindLoopbackPorts.ts'

test.each([
  ['vite with styled port', '  \u001B[32m➜\u001B[39m  Local:   \u001B[36mhttp://localhost:\u001B[1m5173\u001B[22m/\u001B[39m\r\n', [5173]],
  ['sentence end', 'Listening on http://localhost:3000.\n', [3000]],
  ['ipv4', 'http://127.0.0.1:8080/path\n', [8080]],
  ['ipv6', 'http://[::1]:8081\n', [8081]],
  ['any address', 'Serving HTTP on 0.0.0.0 port 8000 (http://0.0.0.0:8000/) ...\n', [8000]],
  ['https', 'https://localhost:8443 \n', [8443]],
  ['several links', 'http://localhost:3000\nhttp://localhost:3001\nhttp://localhost:3000\n', [3000, 3001]],
  ['external host', 'http://example.com:3000/ http://localhost.example.com:3000/ http://192.168.0.2:5173/\n', []],
  ['invalid port', 'http://localhost:0/ http://localhost:65536/ http://localhost:123456/\n', []],
  ['no link', 'localhost:3000\n', []],
])('findLoopbackPorts - %s', (_name, text, ports) => {
  expect(findLoopbackPorts(text).ports).toEqual(ports)
})

test('findLoopbackPorts - waits for the rest of a port that is split between chunks', () => {
  const first = findLoopbackPorts('ready\r\nhttp://localhost:51')
  expect(first).toEqual({ pending: 'http://localhost:51', ports: [] })
  expect(findLoopbackPorts(`${first.pending}73/\r\n`)).toEqual({ pending: '', ports: [5173] })
})

test('findLoopbackPorts - limits the pending text', () => {
  expect(findLoopbackPorts('a'.repeat(10_000)).pending).toHaveLength(256)
})

test.each([
  ['http://localhost:5173/', 5173],
  ['http://127.0.0.1:3000/a?b#c', 3000],
  ['http://[::1]:3000/', 3000],
  ['http://0.0.0.0:3000/', 3000],
  ['http://localhost/', 80],
  ['https://localhost/', 443],
  ['https://example.com:5173/', undefined],
  ['http://localhost.example.com/', undefined],
])('getLoopbackPort - %s', (uri, port) => {
  expect(getLoopbackPort(uri)).toBe(port)
})
