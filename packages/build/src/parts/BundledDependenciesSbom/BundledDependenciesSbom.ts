import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import * as JsonFile from '../JsonFile/JsonFile.ts'
import * as Path from '../Path/Path.ts'

/**
 * File name of the CycloneDX SBOM that worker packages publish next to their entry file,
 * listing the third-party npm packages inlined into the worker bundle.
 */
export const workerSbomFileName = 'bundled-dependencies.cdx.json'

export const staticServerSbomFileName = 'static-server.cdx.json'

const bundledDependenciesProperty = 'lvce-editor:bundled-dependencies'

export interface WorkerSbomInput {
  readonly name: string
  /** CycloneDX document published by the worker, or undefined when the worker does not publish one. */
  readonly sbom: any
  readonly version: string
}

interface WorkerEntry {
  readonly defaultPath?: string
  readonly productionPath?: string
}

export const getPurl = (name: string, version: string): string => {
  const encodedName = name.startsWith('@') ? `%40${name.slice(1)}` : name
  return `pkg:npm/${encodedName}@${encodeURIComponent(version)}`
}

const getNameParts = (name: string): { readonly group?: string; readonly name: string } => {
  if (name.startsWith('@')) {
    const slashIndex = name.indexOf('/')
    return { group: name.slice(0, slashIndex), name: name.slice(slashIndex + 1) }
  }
  return { name }
}

const getNpmComponent = (name: string, version: string) => {
  const purl = getPurl(name, version)
  return {
    type: 'library',
    'bom-ref': purl,
    ...getNameParts(name),
    version,
    purl,
  }
}

const compareStrings = (a: string, b: string): number => {
  if (a < b) {
    return -1
  }
  if (a > b) {
    return 1
  }
  return 0
}

const validateWorkerSbom = (worker: WorkerSbomInput): void => {
  const { sbom } = worker
  if (!sbom || sbom.bomFormat !== 'CycloneDX' || !Array.isArray(sbom.components)) {
    throw new Error(`Invalid bundled dependency SBOM for ${worker.name}@${worker.version}`)
  }
}

/**
 * Merges the SBOMs published by worker packages into one CycloneDX document. Every worker
 * package is listed as a component; workers that publish no SBOM are marked so that their
 * bundled dependencies are known to be missing rather than silently absent.
 */
export const mergeWorkerSboms = ({
  name,
  version,
  workers,
}: {
  readonly name: string
  readonly version: string
  readonly workers: readonly WorkerSbomInput[]
}) => {
  const rootComponent = getNpmComponent(name, version)
  const components = new Map<string, any>()
  const dependencies = new Map<string, Set<string>>()
  const rootDependencies = new Set<string>()
  for (const worker of workers) {
    const workerComponent = getNpmComponent(worker.name, worker.version)
    const workerRef = workerComponent['bom-ref']
    rootDependencies.add(workerRef)
    if (components.has(workerRef)) {
      continue
    }
    const workerDependencies = new Set<string>()
    dependencies.set(workerRef, workerDependencies)
    if (worker.sbom === undefined) {
      components.set(workerRef, {
        ...workerComponent,
        properties: [{ name: bundledDependenciesProperty, value: 'not-provided' }],
      })
      continue
    }
    validateWorkerSbom(worker)
    components.set(workerRef, {
      ...workerComponent,
      properties: [{ name: bundledDependenciesProperty, value: 'listed' }],
    })
    for (const component of worker.sbom.components) {
      const ref = component.purl || `${workerRef}#${component['bom-ref'] || component.name}`
      workerDependencies.add(ref)
      if (!components.has(ref)) {
        components.set(ref, { ...component, 'bom-ref': ref })
      }
    }
  }
  const sortedComponents = [...components.values()].toSorted((a, b) => compareStrings(a['bom-ref'], b['bom-ref']))
  return {
    $schema: 'http://cyclonedx.org/schema/bom-1.6.schema.json',
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: {
      component: rootComponent,
      properties: [
        {
          name: 'lvce-editor:sbom:scope',
          value: 'Prebuilt worker packages shipped in static-server and the third-party npm packages bundled into them',
        },
      ],
    },
    components: sortedComponents,
    dependencies: [
      { ref: rootComponent['bom-ref'], dependsOn: [...rootDependencies].toSorted(compareStrings) },
      ...[...dependencies]
        .filter(([, dependsOn]) => dependsOn.size > 0)
        .toSorted(([a], [b]) => compareStrings(a, b))
        .map(([ref, dependsOn]) => ({ ref, dependsOn: [...dependsOn].toSorted(compareStrings) })),
    ],
  }
}

const getPackageDirectory = (entryPath: string): string => {
  let directory = Path.dirname(entryPath)
  for (let i = 0; i < 3; i++) {
    if (existsSync(Path.join(directory, 'package.json'))) {
      return directory
    }
    directory = Path.dirname(directory)
  }
  throw new Error(`No package.json found for worker entry ${entryPath}`)
}

const readOptionalJson = async (path: string): Promise<any> => {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

/**
 * Reads the package metadata and bundled dependency SBOM of every worker package listed in Workers.json.
 */
export const collectWorkerSboms = async ({
  workers,
  getWorkerSourcePath,
}: {
  readonly getWorkerSourcePath: (worker: WorkerEntry) => string
  readonly workers: readonly WorkerEntry[]
}): Promise<readonly WorkerSbomInput[]> => {
  const packageDirectories = new Set<string>()
  const result: WorkerSbomInput[] = []
  for (const worker of workers) {
    if (!worker.defaultPath || !worker.productionPath) {
      continue
    }
    const entryPath = getWorkerSourcePath(worker)
    if (!entryPath) {
      continue
    }
    const absoluteEntryPath = Path.absolute(entryPath)
    const packageDirectory = getPackageDirectory(absoluteEntryPath)
    if (packageDirectories.has(packageDirectory)) {
      continue
    }
    packageDirectories.add(packageDirectory)
    const packageJson = await JsonFile.readJson(Path.join(packageDirectory, 'package.json'))
    if (!packageJson.name || !packageJson.version) {
      continue
    }
    const sbom = await readOptionalJson(Path.join(Path.dirname(absoluteEntryPath), workerSbomFileName))
    result.push({ name: packageJson.name, version: packageJson.version, sbom })
  }
  return result
}

export const writeStaticServerSbom = async ({
  to,
  version,
  workers,
  getWorkerSourcePath,
}: {
  readonly getWorkerSourcePath: (worker: WorkerEntry) => string
  readonly to: string
  readonly version: string
  readonly workers: readonly WorkerEntry[]
}) => {
  const workerSboms = await collectWorkerSboms({ workers, getWorkerSourcePath })
  const sbom = mergeWorkerSboms({ name: '@lvce-editor/static-server', version, workers: workerSboms })
  await JsonFile.writeJson({ to, value: sbom })
  return sbom
}
