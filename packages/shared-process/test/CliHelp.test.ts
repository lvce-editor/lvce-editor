import { beforeEach, expect, jest, test } from '@jest/globals'

beforeEach(() => {
  jest.resetModules()
})

jest.unstable_mockModule('../src/parts/Exit/Exit', () => {
  return {
    exit: jest.fn(),
  }
})
jest.unstable_mockModule('../src/parts/Logger/Logger', () => {
  return {
    info: jest.fn(),
  }
})

const CliHelp = await import('../src/parts/CliHelp/CliHelp.js')
const Logger = await import('../src/parts/Logger/Logger.js')
const Exit = await import('../src/parts/Exit/Exit.js')

test('handleCliArgs', async () => {
  await CliHelp.handleCliArgs({})
  expect(Logger.info).toHaveBeenCalledTimes(1)
  expect(Logger.info).toHaveBeenCalledWith(`lvce-oss v0.0.0-dev

Usage:
  lvce-oss [path]
  lvce-oss --prompt <text> [--model <id>]

General options:
  --layout <ide|chat|board>  Choose the initial layout of a new window.
  --asar                  Run the application from a cached ASAR archive.
  --transient             Run with temporary data and extension directories.

Prompt mode:
  --prompt <text>         Run a chat task and print the final answer to stdout.
  --model <id>            Select a chat model for the task.
                         Use claude-opus-5-5-your-key for connected Claude Opus 5.5.
  --session-log <path>    Write live chat messages and tool activity to a new JSONL file.
  --subagents <count>     Set the delegation limit for read-only tasks (1 to 8).

Extension development:
  --link <path|file-uri>    Link an extension for this run. May be repeated.
  --start-dev-server        Run npm run dev in linked extension folders.
  --hot-reload              Restart linked extensions when their files change.

Diagnostics:
  --trace-ipc=<worker-ids>  Trace comma-separated worker IDs (or *) to JSONL.
                            Traces can be large and contain source code.
  --no-cache-cleanup        Skip occasional expired cache cleanup on startup.
`)
})
