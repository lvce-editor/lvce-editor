import * as ApplicationFileSystem from '../ApplicationFileSystem/ApplicationFileSystem.ts'
import * as ExtensionManagementWorker from '../ExtensionManagementWorker/ExtensionManagementWorker.js'
import * as FileSystem from '../FileSystem/FileSystem.js'
import * as GetActiveEditor from '../GetActiveEditor/GetActiveEditor.js'
import * as Languages from '../Languages/Languages.js'
import * as LanguagesState from '../LanguagesState/LanguagesState.js'

// Diagnostic providers run per document (for example a language server), so
// one request reads at most this many documents.
export const maxUris = 50

export interface Diagnostic {
  readonly code?: number | string
  readonly columnIndex: number
  readonly endColumnIndex?: number
  readonly endRowIndex?: number
  readonly message: string
  readonly rowIndex: number
  readonly source?: string
  readonly tags?: readonly number[]
  readonly type?: string
  readonly uri: string
}

export interface DiagnosticTextDocument {
  readonly documentId?: number
  readonly languageId: string
  readonly text: string
  readonly uri: string
}

interface OpenTextDocument {
  readonly id: number
  readonly text: string
}

export interface DiagnosticsDependencies {
  readonly executeDiagnosticProvider: (textDocument: DiagnosticTextDocument, applicationId?: string) => Promise<readonly unknown[]>
  readonly getLanguageId: (uri: string, text: string) => string
  readonly getOpenEditorUris: (applicationId?: string) => Promise<readonly unknown[]>
  readonly getOpenTextDocument: (uri: string, applicationId?: string) => Promise<OpenTextDocument | undefined>
  readonly readFile: (uri: string, applicationId?: string) => Promise<string>
}

const getRequestedUris = (uris: unknown): readonly string[] => {
  if (!Array.isArray(uris)) {
    throw new TypeError('uris must be an array of strings')
  }
  for (const uri of uris) {
    if (typeof uri !== 'string' || !uri) {
      throw new TypeError('uris must be an array of strings')
    }
  }
  const unique = [...new Set(uris as readonly string[])]
  if (unique.length > maxUris) {
    throw new RangeError(`Diagnostics can be requested for at most ${maxUris} uris`)
  }
  return unique
}

const getOpenEditorUris = async (dependencies: DiagnosticsDependencies, applicationId?: string): Promise<readonly string[]> => {
  const uris = await dependencies.getOpenEditorUris(applicationId)
  const unique = [...new Set(uris.filter((uri): uri is string => typeof uri === 'string' && uri !== ''))]
  return unique.slice(0, maxUris)
}

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const normalizeDiagnostics = (diagnostics: unknown, uri: string): readonly Diagnostic[] => {
  if (!Array.isArray(diagnostics)) {
    return []
  }
  const normalized: Diagnostic[] = []
  for (const diagnostic of diagnostics) {
    if (!isObject(diagnostic) || typeof diagnostic.message !== 'string') {
      continue
    }
    normalized.push({
      ...(diagnostic as unknown as Diagnostic),
      uri: typeof diagnostic.uri === 'string' && diagnostic.uri ? diagnostic.uri : uri,
    })
  }
  return normalized
}

const getDiagnosticsForUri = async (dependencies: DiagnosticsDependencies, uri: string, applicationId?: string): Promise<readonly Diagnostic[]> => {
  // Prefer the open editor: it can contain unsaved changes that differ from the file on disk.
  const openDocument = await dependencies.getOpenTextDocument(uri, applicationId)
  const text = openDocument ? openDocument.text : await dependencies.readFile(uri, applicationId)
  const languageId = dependencies.getLanguageId(uri, text)
  if (!languageId || languageId === 'unknown') {
    return []
  }
  const textDocument: DiagnosticTextDocument = {
    ...(openDocument && { documentId: openDocument.id }),
    languageId,
    text,
    uri,
  }
  const diagnostics = await dependencies.executeDiagnosticProvider(textDocument, applicationId)
  return normalizeDiagnostics(diagnostics, uri)
}

/**
 * Runs the diagnostic providers for the given uris and returns their current diagnostics.
 * Without uris, it uses the documents open in the editor (at most `maxUris`).
 * Explicitly requested uris fail when they cannot be read; open editors that cannot be read are skipped.
 */
export const getDiagnosticsWithDependencies = async (
  dependencies: DiagnosticsDependencies,
  uris?: unknown,
  applicationId?: string,
): Promise<readonly Diagnostic[]> => {
  const results: Diagnostic[] = []
  if (uris === undefined || uris === null) {
    for (const uri of await getOpenEditorUris(dependencies, applicationId)) {
      try {
        results.push(...(await getDiagnosticsForUri(dependencies, uri, applicationId)))
      } catch {
        // Some tabs are not text files (for example settings or previews).
      }
    }
    return results
  }
  for (const uri of getRequestedUris(uris)) {
    results.push(...(await getDiagnosticsForUri(dependencies, uri, applicationId)))
  }
  return results
}

const getFirstLine = (text: string): string => {
  const lineFeedIndex = text.indexOf('\n')
  const line = lineFeedIndex === -1 ? text : text.slice(0, lineFeedIndex)
  return line.endsWith('\r') ? line.slice(0, -1) : line
}

const getLanguageId = (uri: string, text: string): string => {
  const explicitLanguageId = LanguagesState.getExplicitLanguageId(uri)
  if (typeof explicitLanguageId === 'string' && explicitLanguageId) {
    return explicitLanguageId
  }
  const languageId = Languages.getLanguageId(uri)
  if (languageId !== 'unknown') {
    return languageId
  }
  return Languages.getLanguageIdByFirstLine(getFirstLine(text))
}

const executeDiagnosticProvider = (textDocument: DiagnosticTextDocument, applicationId?: string): Promise<readonly unknown[]> => {
  return applicationId === undefined
    ? ExtensionManagementWorker.invoke('Extensions.executeDiagnosticProvider', textDocument)
    : ExtensionManagementWorker.invoke('Extensions.invokeForApplication', applicationId, 'Extensions.executeDiagnosticProvider', textDocument)
}

const readFile = (uri: string, applicationId?: string): Promise<string> => {
  return applicationId === undefined ? FileSystem.readFile(uri) : ApplicationFileSystem.execute(applicationId, 'readFile', uri)
}

const defaultDependencies: DiagnosticsDependencies = {
  executeDiagnosticProvider,
  getLanguageId,
  getOpenEditorUris: GetActiveEditor.getOpenEditorUris,
  getOpenTextDocument: GetActiveEditor.getOpenTextDocument,
  readFile,
}

export const getDiagnostics = (uris?: unknown, applicationId?: string): Promise<readonly Diagnostic[]> => {
  return getDiagnosticsWithDependencies(defaultDependencies, uris, applicationId)
}
