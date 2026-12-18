// Writes the combined bundled dependency SBOM that static-server ships, without running a full build.
// Usage: node packages/build/bin/bundled-dependencies-sbom.ts [output-path]
import * as BundledDependenciesSbom from '../src/parts/BundledDependenciesSbom/BundledDependenciesSbom.ts'
import * as BundleWorkers from '../src/parts/BundleWorkers/BundleWorkers.ts'
import * as JsonFile from '../src/parts/JsonFile/JsonFile.ts'
import * as Path from '../src/parts/Path/Path.ts'
import * as Version from '../src/parts/Version/Version.ts'

const to = Path.absolute(process.argv[2] || `packages/build/.tmp/${BundledDependenciesSbom.staticServerSbomFileName}`)
const workers = await JsonFile.readJson(BundleWorkers.workersJsonPath)
const sbom = await BundledDependenciesSbom.writeStaticServerSbom({
  to,
  version: await Version.getVersion(),
  workers,
  getWorkerSourcePath: (worker) => BundleWorkers.getWorkerSourcePath(worker.defaultPath),
})
const workerComponents = sbom.components.filter((component) => component.properties?.length)
const withoutSbom = workerComponents.filter((component) => component.properties.some((property) => property.value === 'not-provided'))
console.info(
  `[bundled-dependencies-sbom] wrote ${to}: ${sbom.components.length} components, ${workerComponents.length} worker packages, ${withoutSbom.length} without a bundled dependency SBOM`,
)
