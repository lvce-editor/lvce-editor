import { expect, test } from '@jest/globals'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  collectWorkerSboms,
  getPurl,
  mergeWorkerSboms,
  workerSbomFileName,
  writeStaticServerSbom,
} from '../src/parts/BundledDependenciesSbom/BundledDependenciesSbom.ts'

const katex = {
  type: 'library',
  'bom-ref': 'pkg:npm/katex@0.18.10',
  name: 'katex',
  version: '0.18.10',
  purl: 'pkg:npm/katex@0.18.10',
  licenses: [{ expression: 'MIT' }],
}

const rpc = {
  type: 'library',
  'bom-ref': 'pkg:npm/%40lvce-editor/rpc@6.18.0',
  group: '@lvce-editor',
  name: 'rpc',
  version: '6.18.0',
  purl: 'pkg:npm/%40lvce-editor/rpc@6.18.0',
}

const createWorkerSbom = (components) => {
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    components,
  }
}

test('getPurl encodes npm scopes', () => {
  expect(getPurl('@lvce-editor/static-server', '1.2.3')).toBe('pkg:npm/%40lvce-editor/static-server@1.2.3')
  expect(getPurl('katex', '0.18.10')).toBe('pkg:npm/katex@0.18.10')
})

test('mergeWorkerSboms combines worker components and deduplicates shared packages', () => {
  const sbom = mergeWorkerSboms({
    name: '@lvce-editor/static-server',
    version: '1.0.0',
    workers: [
      { name: '@lvce-editor/chat-math-worker', version: '1.2.0', sbom: createWorkerSbom([katex, rpc]) },
      { name: '@lvce-editor/about-view', version: '3.0.0', sbom: createWorkerSbom([rpc]) },
      { name: '@lvce-editor/explorer-view', version: '5.0.0', sbom: undefined },
    ],
  })
  expect(sbom.bomFormat).toBe('CycloneDX')
  expect(sbom.specVersion).toBe('1.6')
  expect(sbom.metadata.component.purl).toBe('pkg:npm/%40lvce-editor/static-server@1.0.0')
  expect(sbom.components.map((component) => component.purl)).toEqual([
    'pkg:npm/%40lvce-editor/about-view@3.0.0',
    'pkg:npm/%40lvce-editor/chat-math-worker@1.2.0',
    'pkg:npm/%40lvce-editor/explorer-view@5.0.0',
    'pkg:npm/%40lvce-editor/rpc@6.18.0',
    'pkg:npm/katex@0.18.10',
  ])
  expect(sbom.components.find((component) => component.name === 'katex')).toEqual(katex)
  expect(sbom.components.find((component) => component.name === 'explorer-view').properties).toEqual([
    { name: 'lvce-editor:bundled-dependencies', value: 'not-provided' },
  ])
  expect(sbom.components.find((component) => component.name === 'chat-math-worker').properties).toEqual([
    { name: 'lvce-editor:bundled-dependencies', value: 'listed' },
  ])
  expect(sbom.dependencies).toEqual([
    {
      ref: 'pkg:npm/%40lvce-editor/static-server@1.0.0',
      dependsOn: [
        'pkg:npm/%40lvce-editor/about-view@3.0.0',
        'pkg:npm/%40lvce-editor/chat-math-worker@1.2.0',
        'pkg:npm/%40lvce-editor/explorer-view@5.0.0',
      ],
    },
    { ref: 'pkg:npm/%40lvce-editor/about-view@3.0.0', dependsOn: ['pkg:npm/%40lvce-editor/rpc@6.18.0'] },
    { ref: 'pkg:npm/%40lvce-editor/chat-math-worker@1.2.0', dependsOn: ['pkg:npm/%40lvce-editor/rpc@6.18.0', 'pkg:npm/katex@0.18.10'] },
  ])
})

test('mergeWorkerSboms rejects invalid worker SBOMs', () => {
  expect(() =>
    mergeWorkerSboms({
      name: '@lvce-editor/static-server',
      version: '1.0.0',
      workers: [{ name: '@lvce-editor/chat-math-worker', version: '1.2.0', sbom: { bomFormat: 'SPDX' } }],
    }),
  ).toThrow('Invalid bundled dependency SBOM for @lvce-editor/chat-math-worker@1.2.0')
})

const writeWorkerPackage = async (root: string, name: string, version: string, entry: string, sbom?: object) => {
  const packageDirectory = join(root, 'node_modules', name)
  const entryPath = join(packageDirectory, entry)
  await mkdir(join(entryPath, '..'), { recursive: true })
  await writeFile(join(packageDirectory, 'package.json'), JSON.stringify({ name, version }))
  await writeFile(entryPath, '')
  if (sbom) {
    await writeFile(join(entryPath, '..', workerSbomFileName), JSON.stringify(sbom))
  }
  return entryPath
}

test('collectWorkerSboms reads each worker package once and tolerates missing SBOMs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bundled-dependencies-sbom-'))
  try {
    const chatMath = await writeWorkerPackage(root, '@lvce-editor/chat-math-worker', '1.2.0', 'dist/chatMathWorkerMain.js', createWorkerSbom([katex]))
    const about = await writeWorkerPackage(root, '@lvce-editor/about-view', '3.0.0', 'dist/aboutWorkerMain.js')
    const cache = await writeWorkerPackage(root, '@lvce-editor/cache-worker', '1.0.0', 'cacheWorkerMain.js')
    const paths = {
      chatMath,
      about,
      notificationCenter: join(about, '..', 'notificationCenterWorkerMain.js'),
      cache,
    }
    const workers = [
      { defaultPath: 'chatMath', productionPath: '/packages/chat-math-worker/dist/chatMathWorkerMain.js' },
      { defaultPath: 'about', productionPath: '/packages/about-view/dist/aboutWorkerMain.js' },
      { defaultPath: 'notificationCenter', productionPath: '/packages/about-view/dist/notificationCenterWorkerMain.js' },
      { defaultPath: 'cache', productionPath: '/packages/cache-worker/cacheWorkerMain.js' },
      { defaultPath: 'missing', productionPath: '/packages/missing/dist/missing.js' },
      { defaultPath: 'noProductionPath' },
    ]
    const result = await collectWorkerSboms({
      workers,
      getWorkerSourcePath: (worker) => (worker.defaultPath && paths[worker.defaultPath]) || '',
    })
    expect(result).toEqual([
      { name: '@lvce-editor/chat-math-worker', version: '1.2.0', sbom: createWorkerSbom([katex]) },
      { name: '@lvce-editor/about-view', version: '3.0.0', sbom: undefined },
      { name: '@lvce-editor/cache-worker', version: '1.0.0', sbom: undefined },
    ])

    const to = join(root, 'static-server', 'static-server.cdx.json')
    await writeStaticServerSbom({
      to,
      version: '1.0.0',
      workers,
      getWorkerSourcePath: (worker) => (worker.defaultPath && paths[worker.defaultPath]) || '',
    })
    const written = JSON.parse(await readFile(to, 'utf8'))
    expect(written.metadata.component.name).toBe('static-server')
    expect(written.components.map((component) => component.purl)).toContain('pkg:npm/katex@0.18.10')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
