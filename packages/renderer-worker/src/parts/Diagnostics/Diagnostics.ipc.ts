import * as Diagnostics from './Diagnostics.ts'

export const name = 'Diagnostics'

export const Commands = {
  getDiagnostics: (uris?: unknown) => Diagnostics.getDiagnostics(uris),
}
