import { open, type FileHandle } from 'node:fs/promises'

interface SessionLog {
  readonly file: FileHandle
  pending: Promise<void>
}

const logs = new Map<string, SessionLog>()

export const append = (id: string, record: object): Promise<void> => {
  const log = logs.get(id)
  if (!log) {
    throw new Error('The prompt session log is closed')
  }
  const line = `${JSON.stringify(record)}\n`
  log.pending = log.pending.then(() => log.file.appendFile(line))
  return log.pending
}

export const close = async (id: string): Promise<void> => {
  const log = logs.get(id)
  if (!log) {
    return
  }
  logs.delete(id)
  try {
    await log.pending
  } finally {
    await log.file.close()
  }
}

export const start = async (id: string, path: string, record: object): Promise<void> => {
  const file = await open(path, 'ax', 0o600)
  logs.set(id, { file, pending: Promise.resolve() })
  try {
    await append(id, record)
  } catch (error) {
    await close(id)
    throw error
  }
}
