import { expect, test } from '@jest/globals'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as PromptSessionLog from '../src/parts/PromptSessionLog/PromptSessionLog.ts'

test('writes each record to a private new file while the session is active', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lvce-prompt-session-'))
  const path = join(directory, 'events.jsonl')
  try {
    await PromptSessionLog.start('session', path, { type: 'session.started' })
    await PromptSessionLog.append('session', { content: 'first\nsecond', type: 'message' })
    const contents = await readFile(path, 'utf8')
    expect(
      contents
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
    ).toEqual([{ type: 'session.started' }, { content: 'first\nsecond', type: 'message' }])
    if (process.platform !== 'win32') {
      expect((await stat(path)).mode & 0o777).toBe(0o600)
    }
    await expect(PromptSessionLog.start('other-session', path, { type: 'session.started' })).rejects.toMatchObject({ code: 'EEXIST' })
    expect(await readFile(path, 'utf8')).toBe(contents)
  } finally {
    await PromptSessionLog.close('session')
    await rm(directory, { recursive: true })
  }
})
