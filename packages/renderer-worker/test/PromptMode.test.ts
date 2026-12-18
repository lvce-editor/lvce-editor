import { beforeEach, expect, jest, test } from '@jest/globals'
import * as JsonRpc from '../src/parts/JsonRpc/JsonRpc.js'
import * as SharedProcessState from '../src/parts/SharedProcessState/SharedProcessState.js'

jest.unstable_mockModule('../src/parts/Command/Command.js', () => ({
  execute: jest.fn(),
  register: jest.fn(),
}))

jest.unstable_mockModule('../src/parts/Exit/Exit.js', () => ({
  exit: jest.fn(),
}))

jest.unstable_mockModule('../src/parts/Process/Process.js', () => ({
  getArgv: jest.fn(),
  writeStderr: jest.fn(),
  writeStdout: jest.fn(),
}))

jest.unstable_mockModule('../src/parts/PromptTrace/PromptTrace.js', () => ({
  create: jest.fn(() => ({ id: 'trace-1' })),
  createId: jest.fn(() => 'trace-1'),
  write: jest.fn(async () => '/workspace/.agent-logs/trace-trace-1.json'),
}))

const Command = await import('../src/parts/Command/Command.js')
const Exit = await import('../src/parts/Exit/Exit.js')
const Process = await import('../src/parts/Process/Process.js')
const PromptMode = await import('../src/parts/PromptMode/PromptMode.js')
const PromptTrace = await import('../src/parts/PromptTrace/PromptTrace.js')

const mockSharedProcess = () => {
  const invoke = jest.fn<(method: string, ...params: readonly unknown[]) => void>()
  SharedProcessState.state.ipc = {
    send({ id, method, params }: { readonly id: number; readonly method: string; readonly params: readonly unknown[] }) {
      try {
        invoke(method, ...params)
        JsonRpc.resolve(id, { id, jsonrpc: '2.0', result: undefined })
      } catch (error) {
        JsonRpc.resolve(id, { error, id, jsonrpc: '2.0' })
      }
    },
  }
  return invoke
}

beforeEach(() => {
  jest.clearAllMocks()
  SharedProcessState.state.ipc = undefined
})

test('parsePrompt - separate value', () => {
  expect(PromptMode.parsePrompt(['/usr/bin/lvce', '--prompt', 'Fix the tests'])).toBe('Fix the tests')
})

test('parsePrompt - equals value', () => {
  expect(PromptMode.parsePrompt(['/usr/bin/lvce', '--prompt=Fix the tests'])).toBe('Fix the tests')
})

test('parsePrompt - absent', () => {
  expect(PromptMode.parsePrompt(['/usr/bin/lvce', '.'])).toBeUndefined()
})

test('getPrompt - reads the Electron argv', async () => {
  // @ts-ignore
  Process.getArgv.mockResolvedValue(['/usr/bin/lvce', '--prompt', 'Fix the tests'])
  await expect(PromptMode.getPrompt()).resolves.toBe('Fix the tests')
})

test('parsePromptOptions - reads workspace sandbox and backend flags', () => {
  expect(
    PromptMode.parsePromptOptions([
      '/usr/bin/lvce',
      '--prompt=Fix the tests',
      '--allow-read',
      '.',
      '--allow-write=.',
      '--backend-url',
      'http://localhost:3000',
    ]),
  ).toEqual({
    allowReadRoot: '.',
    allowWriteRoot: '.',
    backendUrl: 'http://localhost:3000',
    prompt: 'Fix the tests',
  })
})

test('getPromptOptions - reads prompt mode options from the Electron argv', async () => {
  // @ts-ignore
  Process.getArgv.mockResolvedValue(['/usr/bin/lvce', '--prompt', 'Inspect files', '--allow-read', '.'])

  await expect(PromptMode.getPromptOptions()).resolves.toEqual({
    allowReadRoot: '.',
    prompt: 'Inspect files',
  })
})

test('parsePromptOptions - reads the model without treating prompt text as a flag', () => {
  expect(PromptMode.parsePromptOptions(['/usr/bin/lvce', '--prompt', '--model', '--model=claude-opus-5-5-your-key'])).toEqual({
    model: 'claude-opus-5-5-your-key',
    prompt: '--model',
  })
  expect(PromptMode.parsePromptOptions(['/usr/bin/lvce', '--prompt=Inspect files', '--model', 'claude/claude-opus-5-5'])).toEqual({
    model: 'claude/claude-opus-5-5',
    prompt: 'Inspect files',
  })
})

test('run - executes the headless chat and exits successfully', async () => {
  // @ts-ignore
  Command.execute.mockResolvedValueOnce({
    sessionId: 'session-1',
    status: 'completed',
    task: {
      events: [
        { text: 'Working', type: 'assistant-message' },
        { status: 'completed', type: 'status' },
        { text: 'Done', type: 'assistant-message' },
      ],
    },
    trace: [],
  })

  await PromptMode.run('Fix the tests')

  expect(Command.execute).toHaveBeenCalledWith('ExtensionHost.executeCommand', 'chat2.runPrompt', 'Fix the tests')
  expect(Process.writeStdout).toHaveBeenCalledWith('Done\n')
  expect(Process.writeStderr).not.toHaveBeenCalled()
  expect(PromptTrace.write).toHaveBeenCalledWith({ id: 'trace-1' })
  expect(Exit.exit).toHaveBeenCalledWith(0)
})

test.each([
  ['claude-opus-5-5-your-key', 'claude/claude-opus-5-5'],
  ['claude/claude-opus-5-5', 'claude/claude-opus-5-5'],
  ['gpt-6-luna', 'gpt-6-luna'],
])('run - selects %s and prints the final response', async (model, modelId) => {
  // @ts-ignore
  Command.execute.mockResolvedValueOnce({
    status: 'completed',
    task: { events: [{ text: '2', type: 'assistant-message' }] },
  })

  await PromptMode.run({ allowReadRoot: '.', model, prompt: 'What is 1+1?' }, { authAccessToken: 'access-token-1' })

  expect(Command.execute).toHaveBeenCalledWith(
    'ExtensionHost.executeCommand',
    'chat2.runPrompt',
    'What is 1+1?',
    modelId,
    { allowRead: true, allowWrite: false, root: '.' },
    'access-token-1',
  )
  expect(Process.writeStdout).toHaveBeenCalledWith('2\n')
  expect(Exit.exit).toHaveBeenCalledWith(0)
})

test('run - reports a missing model value', async () => {
  await PromptMode.run({ model: '', prompt: 'Inspect files' })

  expect(Command.execute).not.toHaveBeenCalled()
  expect(Process.writeStdout).not.toHaveBeenCalled()
  expect(Process.writeStderr).toHaveBeenCalledWith('--model requires a model ID\n')
  expect(Exit.exit).toHaveBeenCalledWith(1)
})

test('run - passes a read-only workspace sandbox to headless chat', async () => {
  // @ts-ignore
  Command.execute.mockResolvedValueOnce({
    sessionId: 'session-1',
    status: 'completed',
    task: { events: [] },
    trace: [],
  })

  await PromptMode.run({ allowReadRoot: '.', prompt: 'Inspect the tests' })

  const fileSystemAccess = {
    allowRead: true,
    allowWrite: false,
    root: '.',
  }
  expect(Command.execute).toHaveBeenCalledWith('ExtensionHost.executeCommand', 'chat2.runPrompt', 'Inspect the tests', undefined, fileSystemAccess)
  expect(PromptTrace.create).toHaveBeenCalledWith(expect.objectContaining({ fileSystemAccess }))
  expect(Exit.exit).toHaveBeenCalledWith(0)
})

test('run - passes the restored startup access token to headless chat', async () => {
  // @ts-ignore
  Command.execute.mockResolvedValueOnce({
    sessionId: 'session-1',
    status: 'completed',
    task: { events: [] },
    trace: [],
  })

  await PromptMode.run('Fix the tests', { authAccessToken: 'access-token-1' })

  expect(Command.execute).toHaveBeenCalledWith(
    'ExtensionHost.executeCommand',
    'chat2.runPrompt',
    'Fix the tests',
    undefined,
    undefined,
    'access-token-1',
  )
  expect(Exit.exit).toHaveBeenCalledWith(0)
})

test('run - makes workspace write access imply read access', async () => {
  // @ts-ignore
  Command.execute.mockResolvedValueOnce({
    sessionId: 'session-1',
    status: 'completed',
    task: { events: [] },
    trace: [],
  })

  await PromptMode.run({ allowWriteRoot: '.', prompt: 'Fix the tests' })

  expect(Command.execute).toHaveBeenCalledWith('ExtensionHost.executeCommand', 'chat2.runPrompt', 'Fix the tests', undefined, {
    allowRead: true,
    allowWrite: true,
    root: '.',
  })
})

test('run - rejects sandbox roots outside the workspace', async () => {
  await PromptMode.run({ allowReadRoot: '/tmp', prompt: 'Inspect files' })

  expect(Command.execute).not.toHaveBeenCalled()
  expect(Process.writeStderr).toHaveBeenCalledWith('--allow-read currently only supports the workspace root "."\n')
  expect(Exit.exit).toHaveBeenCalledWith(1)
})

test('run - reports failures and exits unsuccessfully', async () => {
  // @ts-ignore
  Command.execute.mockResolvedValue({
    error: 'Model request failed',
    errorCode: 'E_MODEL_REQUEST_FAILED',
    sessionId: 'session-1',
    status: 'failed',
    trace: [],
  })

  await PromptMode.run('Fix the tests')

  expect(Process.writeStderr).toHaveBeenCalledWith('Model request failed (E_MODEL_REQUEST_FAILED)\n')
  expect(Process.writeStderr).toHaveBeenCalledWith('Trace: /workspace/.agent-logs/trace-trace-1.json\n')
  expect(Process.writeStdout).not.toHaveBeenCalled()
  expect(PromptTrace.create).toHaveBeenCalledWith(
    expect.objectContaining({
      error: 'Model request failed',
      errorCode: 'E_MODEL_REQUEST_FAILED',
    }),
  )
  expect(Exit.exit).toHaveBeenCalledWith(1)
})

test('run - logs chat messages before completion and retains stdout for the answer', async () => {
  const sharedProcess = mockSharedProcess()
  const message = { content: [], model: 'test-model', role: 'assistant', timestamp: 1 }
  jest.mocked(Command.execute).mockImplementationOnce(async () => {
    const [command, append] = jest.mocked(Command.register).mock.calls[0]
    expect(command).toBe('PromptMode.appendSessionEvent')
    await append('unrelated-run', message)
    await append('trace-1', message)
    expect(sharedProcess).toHaveBeenCalledWith('ElectronProcess.appendPromptSessionLog', 'trace-1', { message, type: 'message' })
    return {
      status: 'completed',
      task: { events: [{ text: 'Answer', type: 'assistant-message' }], modelId: 'test-model' },
    }
  })

  const options = PromptMode.parsePromptOptions(['/usr/bin/lvce', '--prompt=Research', '--session-log=events.jsonl', '--model=test-model'])
  await PromptMode.run(options, { authAccessToken: 'access-token-1' })

  expect(Command.execute).toHaveBeenCalledWith(
    'ExtensionHost.executeCommand',
    'chat2.runPrompt',
    'Research',
    'test-model',
    undefined,
    'access-token-1',
    'trace-1',
  )
  expect(sharedProcess).toHaveBeenNthCalledWith(
    1,
    'ElectronProcess.startPromptSessionLog',
    'trace-1',
    'events.jsonl',
    expect.objectContaining({ model: 'test-model', type: 'session.started' }),
  )
  expect(sharedProcess).toHaveBeenNthCalledWith(
    3,
    'ElectronProcess.appendPromptSessionLog',
    'trace-1',
    expect.objectContaining({ model: 'test-model', type: 'session.completed' }),
  )
  expect(sharedProcess).toHaveBeenNthCalledWith(4, 'ElectronProcess.closePromptSessionLog', 'trace-1')
  expect(Process.writeStdout).toHaveBeenCalledWith('Answer\n')
  expect(PromptTrace.write).not.toHaveBeenCalled()
})

test('run - rejects an existing session log before making a model request', async () => {
  mockSharedProcess().mockImplementationOnce(() => {
    throw new Error('File already exists')
  })
  await PromptMode.run({ prompt: 'Research', sessionLog: 'events.jsonl' })

  expect(Command.execute).not.toHaveBeenCalled()
  expect(Process.writeStderr).toHaveBeenCalledWith('File already exists\n')
  expect(Exit.exit).toHaveBeenCalledWith(1)
})

test('run - reports trace write failures and exits unsuccessfully', async () => {
  // @ts-ignore
  Command.execute.mockResolvedValue({
    sessionId: 'session-1',
    status: 'completed',
    task: { events: [] },
    trace: [],
  })
  // @ts-ignore
  PromptTrace.write.mockRejectedValueOnce(new Error('Workspace is read-only'))

  await PromptMode.run('Fix the tests')

  expect(Process.writeStderr).toHaveBeenCalledWith('Failed to write agent trace: Workspace is read-only\n')
  expect(Exit.exit).toHaveBeenCalledWith(1)
})

test('run - sends the requested subagent limit to Chat 2', async () => {
  jest.mocked(Command.execute).mockResolvedValueOnce({
    status: 'completed',
    task: { events: [] },
  })
  const options = PromptMode.parsePromptOptions(['/usr/bin/lvce', '--prompt=Research', '--subagents', '3'])
  await PromptMode.run(options)
  expect(Command.execute).toHaveBeenCalledWith('ExtensionHost.executeCommand', 'chat2.runPrompt', 'Research', undefined, undefined, '', undefined, 3)
  expect(Exit.exit).toHaveBeenCalledWith(0)
})

test('run - rejects invalid subagent limits before running Chat 2', async () => {
  await PromptMode.run({ prompt: 'Research', subagents: '9' })
  expect(Command.execute).not.toHaveBeenCalled()
  expect(Process.writeStderr).toHaveBeenCalledWith('--subagents must be an integer from 1 to 8\n')
  expect(Exit.exit).toHaveBeenCalledWith(1)
})
