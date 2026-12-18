import { expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/Exec/Exec.ts', () => {
  return {
    exec: jest.fn(),
  }
})

const Exec = await import('../src/parts/Exec/Exec.ts')
const CommitHash = await import('../src/parts/CommitHash/CommitHash.ts')

test('getCommitHash returns exactly 7 characters even when git would lengthen an ambiguous abbreviation', async () => {
  // @ts-ignore
  Exec.exec.mockImplementation(async (_file: string, args: readonly string[]) => ({
    stdout: args.includes('--short=7') ? '92be000a\n' : '92be000ad20abb7983563e77c090e7ae6c1c44bf\n',
  }))

  expect(await CommitHash.getCommitHash()).toBe('92be000')
})
