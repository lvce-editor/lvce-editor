import { expect, jest, test } from '@jest/globals'
import type { DiagnosticsDependencies } from '../src/parts/Diagnostics/Diagnostics.ts'

const Diagnostics = await import('../src/parts/Diagnostics/Diagnostics.ts')

const createDependencies = (overrides: Partial<DiagnosticsDependencies> = {}) => {
  const dependencies = {
    executeDiagnosticProvider: jest.fn<DiagnosticsDependencies['executeDiagnosticProvider']>(async () => []),
    getLanguageId: jest.fn<DiagnosticsDependencies['getLanguageId']>((uri) => (uri.endsWith('.ts') ? 'typescript' : 'unknown')),
    getOpenEditorUris: jest.fn<DiagnosticsDependencies['getOpenEditorUris']>(async () => []),
    getOpenTextDocument: jest.fn<DiagnosticsDependencies['getOpenTextDocument']>(async () => undefined),
    readFile: jest.fn<DiagnosticsDependencies['readFile']>(async () => 'disk text'),
    ...overrides,
  }
  return dependencies
}

const typeError = {
  columnIndex: 2,
  endColumnIndex: 5,
  endRowIndex: 0,
  message: "Type 'string' is not assignable to type 'number'.",
  rowIndex: 0,
  type: 'error',
}

test('returns provider diagnostics for an open editor uri using the editor text', async () => {
  const dependencies = createDependencies({
    executeDiagnosticProvider: jest.fn<DiagnosticsDependencies['executeDiagnosticProvider']>(async () => [typeError]),
    getOpenTextDocument: jest.fn<DiagnosticsDependencies['getOpenTextDocument']>(async () => ({ id: 7, text: 'const x: number = ""' })),
  })

  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, ['file:///workspace/open.ts'], 'app')).resolves.toEqual([
    { ...typeError, uri: 'file:///workspace/open.ts' },
  ])
  expect(dependencies.getOpenTextDocument).toHaveBeenCalledWith('file:///workspace/open.ts', 'app')
  expect(dependencies.readFile).not.toHaveBeenCalled()
  expect(dependencies.executeDiagnosticProvider).toHaveBeenCalledWith(
    { documentId: 7, languageId: 'typescript', text: 'const x: number = ""', uri: 'file:///workspace/open.ts' },
    'app',
  )
})

test('returns provider diagnostics for a closed file uri by reading the file', async () => {
  const dependencies = createDependencies({
    executeDiagnosticProvider: jest.fn<DiagnosticsDependencies['executeDiagnosticProvider']>(async () => [typeError]),
    readFile: jest.fn<DiagnosticsDependencies['readFile']>(async () => 'const y: number = ""'),
  })

  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, ['file:///workspace/closed.ts'])).resolves.toEqual([
    { ...typeError, uri: 'file:///workspace/closed.ts' },
  ])
  expect(dependencies.readFile).toHaveBeenCalledWith('file:///workspace/closed.ts', undefined)
  expect(dependencies.executeDiagnosticProvider).toHaveBeenCalledWith(
    { languageId: 'typescript', text: 'const y: number = ""', uri: 'file:///workspace/closed.ts' },
    undefined,
  )
})

test('returns an empty list when no diagnostic provider is registered', async () => {
  const dependencies = createDependencies()

  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, ['file:///workspace/a.ts'])).resolves.toEqual([])
  expect(dependencies.executeDiagnosticProvider).toHaveBeenCalledTimes(1)
})

test('does not run providers for files with an unknown language', async () => {
  const dependencies = createDependencies()

  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, ['file:///workspace/notes.unknown'])).resolves.toEqual([])
  expect(dependencies.executeDiagnosticProvider).not.toHaveBeenCalled()
})

test('preserves diagnostic uris from providers and drops invalid items', async () => {
  const dependencies = createDependencies({
    executeDiagnosticProvider: jest.fn<DiagnosticsDependencies['executeDiagnosticProvider']>(async () => [
      { ...typeError, uri: 'file:///workspace/other.ts' },
      null,
      { rowIndex: 1 },
    ]),
  })

  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, ['file:///workspace/a.ts'])).resolves.toEqual([
    { ...typeError, uri: 'file:///workspace/other.ts' },
  ])
})

test('uses open editors and skips unreadable tabs when no uris are given', async () => {
  const dependencies = createDependencies({
    executeDiagnosticProvider: jest.fn<DiagnosticsDependencies['executeDiagnosticProvider']>(async ({ uri }) => [{ ...typeError, uri }]),
    getOpenEditorUris: jest.fn<DiagnosticsDependencies['getOpenEditorUris']>(async () => [
      'file:///workspace/a.ts',
      'settings://',
      'file:///workspace/a.ts',
      'file:///workspace/b.ts',
    ]),
    readFile: jest.fn<DiagnosticsDependencies['readFile']>(async (uri) => {
      if (uri === 'settings://') {
        throw new Error('not a file')
      }
      return ''
    }),
  })

  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies)).resolves.toEqual([
    { ...typeError, uri: 'file:///workspace/a.ts' },
    { ...typeError, uri: 'file:///workspace/b.ts' },
  ])
  expect(dependencies.executeDiagnosticProvider).toHaveBeenCalledTimes(2)
})

test('rejects explicitly requested uris that cannot be read', async () => {
  const dependencies = createDependencies({
    readFile: jest.fn<DiagnosticsDependencies['readFile']>(async () => {
      throw new Error('File not found')
    }),
  })

  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, ['file:///workspace/missing.ts'])).rejects.toThrow('File not found')
})

test('validates requested uris', async () => {
  const dependencies = createDependencies()

  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, 'file:///workspace/a.ts')).rejects.toThrow('uris must be an array of strings')
  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, [1])).rejects.toThrow('uris must be an array of strings')
  const tooMany = Array.from({ length: Diagnostics.maxUris + 1 }, (_, index) => `file:///workspace/${index}.ts`)
  await expect(Diagnostics.getDiagnosticsWithDependencies(dependencies, tooMany)).rejects.toThrow(
    `Diagnostics can be requested for at most ${Diagnostics.maxUris} uris`,
  )
  expect(dependencies.executeDiagnosticProvider).not.toHaveBeenCalled()
})
