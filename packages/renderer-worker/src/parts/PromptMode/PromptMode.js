import * as Command from '../Command/Command.js'
import * as Exit from '../Exit/Exit.js'
import * as Process from '../Process/Process.js'
import * as PromptTrace from '../PromptTrace/PromptTrace.js'
import * as SharedProcess from '../SharedProcess/SharedProcess.js'

const promptFlag = '--prompt'
const allowReadFlag = '--allow-read'
const allowWriteFlag = '--allow-write'
const backendUrlFlag = '--backend-url'
const modelFlag = '--model'
const sessionLogFlag = '--session-log'
const subagentsFlag = '--subagents'
const promptFlags = new Set([promptFlag, allowReadFlag, allowWriteFlag, backendUrlFlag, modelFlag, sessionLogFlag, subagentsFlag])
const connectedKeySuffix = '-your-key'
const unknownErrorCode = 'E_UNKNOWN'

const parseFlagValue = (argv, flag) => {
  const prefix = `${flag}=`
  for (let index = 1; index < argv.length; index++) {
    const argument = argv[index]
    if (argument === flag) {
      return typeof argv[index + 1] === 'string' ? argv[index + 1] : ''
    }
    if (typeof argument === 'string' && argument.startsWith(prefix)) {
      return argument.slice(prefix.length)
    }
    if (promptFlags.has(argument)) {
      index++
    }
  }
  return undefined
}

export const parsePrompt = (argv) => parseFlagValue(argv, promptFlag)

export const getPrompt = async () => {
  const argv = await Process.getArgv()
  return parsePrompt(argv)
}

export const parsePromptOptions = (argv) => {
  const prompt = parsePrompt(argv)
  if (prompt === undefined) {
    return undefined
  }
  const allowReadRoot = parseFlagValue(argv, allowReadFlag)
  const allowWriteRoot = parseFlagValue(argv, allowWriteFlag)
  const backendUrl = parseFlagValue(argv, backendUrlFlag)
  const model = parseFlagValue(argv, modelFlag)
  const sessionLog = parseFlagValue(argv, sessionLogFlag)
  const subagents = parseFlagValue(argv, subagentsFlag)
  return {
    ...(allowReadRoot !== undefined && { allowReadRoot }),
    ...(allowWriteRoot !== undefined && { allowWriteRoot }),
    ...(backendUrl !== undefined && { backendUrl }),
    ...(model !== undefined && { model }),
    ...(sessionLog !== undefined && { sessionLog }),
    ...(subagents !== undefined && { subagents }),
    prompt,
  }
}

export const getPromptOptions = async () => {
  const argv = await Process.getArgv()
  return parsePromptOptions(argv)
}

const getFileSystemAccess = ({ allowReadRoot, allowWriteRoot }) => {
  if (allowReadRoot === undefined && allowWriteRoot === undefined) {
    return undefined
  }
  if (allowReadRoot !== undefined && allowReadRoot !== '.') {
    throw new TypeError('--allow-read currently only supports the workspace root "."')
  }
  if (allowWriteRoot !== undefined && allowWriteRoot !== '.') {
    throw new TypeError('--allow-write currently only supports the workspace root "."')
  }
  return {
    allowRead: allowReadRoot === '.' || allowWriteRoot === '.',
    allowWrite: allowWriteRoot === '.',
    root: '.',
  }
}

const getFinalAssistantMessage = (task) => {
  if (!task || !Array.isArray(task.events)) {
    return ''
  }
  for (let index = task.events.length - 1; index >= 0; index--) {
    const event = task.events[index]
    if (event?.type === 'assistant-message' && typeof event.text === 'string') {
      return event.text
    }
  }
  return ''
}

const getErrorMessage = (error) => {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

const getErrorCode = (error) => {
  if (!error || typeof error !== 'object') {
    return unknownErrorCode
  }
  return typeof error.code === 'string' && error.code ? error.code : unknownErrorCode
}

const getAccessToken = (authState) => {
  if (typeof authState?.authAccessToken === 'string') {
    return authState.authAccessToken
  }
  return typeof authState?.accessToken === 'string' ? authState.accessToken : ''
}

const getModelId = (value) => {
  if (value === undefined) {
    return undefined
  }
  const model = typeof value === 'string' ? value.trim() : ''
  if (!model || model.startsWith('--')) {
    throw new TypeError('--model requires a model ID')
  }
  if (model.startsWith('claude-') && model.endsWith(connectedKeySuffix)) {
    return `claude/${model.slice(0, -connectedKeySuffix.length)}`
  }
  return model
}

const getSubagentLimit = (value) => {
  if (value === undefined) {
    return undefined
  }
  if (!/^[1-8]$/.test(value)) {
    throw new TypeError('--subagents must be an integer from 1 to 8')
  }
  return Number(value)
}

const getCommandArguments = (prompt, modelId, fileSystemAccess, accessToken, traceId, subagentLimit) => {
  if (subagentLimit !== undefined) {
    return [prompt, modelId, fileSystemAccess, accessToken, traceId, subagentLimit]
  }
  if (traceId) {
    return [prompt, modelId, fileSystemAccess, accessToken, traceId]
  }
  if (accessToken) {
    return [prompt, modelId, fileSystemAccess, accessToken]
  }
  if (fileSystemAccess) {
    return [prompt, modelId, fileSystemAccess]
  }
  if (modelId !== undefined) {
    return [prompt, modelId]
  }
  return [prompt]
}

export const run = async (promptOrOptions, authState) => {
  const options = typeof promptOrOptions === 'string' ? { prompt: promptOrOptions } : promptOrOptions
  const prompt = options?.prompt
  const accessToken = getAccessToken(authState)
  const id = PromptTrace.createId()
  const startedAt = new Date().toISOString()
  let errorCode = ''
  let errorMessage = ''
  let fileSystemAccess
  let modelId
  let result
  let logStarted = false
  try {
    if (typeof prompt !== 'string' || !prompt.trim()) {
      throw new TypeError('Prompt must be a non-empty string')
    }
    fileSystemAccess = getFileSystemAccess(options)
    modelId = getModelId(options.model)
    const subagentLimit = getSubagentLimit(options.subagents)
    if (options.sessionLog !== undefined) {
      if (!options.sessionLog.trim() || options.sessionLog.startsWith('--')) {
        throw new TypeError('--session-log requires a path to a new file')
      }
      await SharedProcess.invoke('ElectronProcess.startPromptSessionLog', id, options.sessionLog, {
        id,
        model: modelId,
        timestamp: startedAt,
        type: 'session.started',
        version: 1,
      })
      logStarted = true
      Command.register('PromptMode.appendSessionEvent', async (traceId, message) => {
        if (traceId === id) {
          await SharedProcess.invoke('ElectronProcess.appendPromptSessionLog', id, { message, type: 'message' })
        }
      })
    }
    const commandArguments = getCommandArguments(prompt, modelId, fileSystemAccess, accessToken, logStarted ? id : undefined, subagentLimit)
    result = await Command.execute('ExtensionHost.executeCommand', 'chat2.runPrompt', ...commandArguments)
    if (result?.status !== 'completed') {
      throw new Error(result?.error || 'Chat task failed without an error message')
    }
    const finalMessage = getFinalAssistantMessage(result.task)
    if (finalMessage) {
      await Process.writeStdout(`${finalMessage}\n`)
    }
  } catch (error) {
    errorCode = typeof result?.errorCode === 'string' && result.errorCode ? result.errorCode : getErrorCode(error)
    errorMessage = getErrorMessage(error)
    await Process.writeStderr(`${errorMessage}${errorCode === unknownErrorCode ? '' : ` (${errorCode})`}\n`)
  }
  if (options?.sessionLog === undefined) {
    try {
      const trace = PromptTrace.create({
        error: errorMessage,
        errorCode,
        finishedAt: new Date().toISOString(),
        fileSystemAccess,
        id,
        prompt,
        result,
        startedAt,
      })
      const tracePath = await PromptTrace.write(trace)
      if (errorMessage) {
        await Process.writeStderr(`Trace: ${tracePath}\n`)
      }
    } catch (error) {
      errorMessage ||= getErrorMessage(error)
      await Process.writeStderr(`Failed to write agent trace: ${getErrorMessage(error)}\n`)
    }
  }
  if (logStarted) {
    try {
      try {
        await SharedProcess.invoke('ElectronProcess.appendPromptSessionLog', id, {
          ...(errorMessage && { error: errorMessage, errorCode }),
          model: result?.task?.modelId || modelId,
          sessionId: result?.sessionId,
          taskId: result?.task?.id,
          timestamp: new Date().toISOString(),
          type: errorMessage ? 'session.failed' : 'session.completed',
          usage: result?.task?.contextUsage,
        })
      } finally {
        await SharedProcess.invoke('ElectronProcess.closePromptSessionLog', id)
      }
    } catch (error) {
      errorMessage ||= getErrorMessage(error)
      await Process.writeStderr(`Failed to write prompt session log: ${getErrorMessage(error)}\n`)
    }
  }
  await Exit.exit(errorMessage ? 1 : 0)
}
