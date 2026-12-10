import { afterEach, expect, test } from '@jest/globals'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as LinkedWorkerPreferences from '../src/parts/LinkedWorkerPreferences/LinkedWorkerPreferences.ts'

const originalArgv = process.argv

afterEach(() => {
  process.argv = originalArgv
})

const createPackage = async (packageJson: unknown): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'linked-worker-'))
  await mkdir(join(root, 'dist'), { recursive: true })
  await writeFile(join(root, 'package.json'), JSON.stringify(packageJson))
  return root
}

test('getLinkedWorkerPreferences - resolves a linked worker package', async () => {
  const root = await createPackage({
    main: 'dist/mainAreaWorkerMain.js',
    name: '@lvce-editor/main-area-worker',
  })
  process.argv = [...originalArgv, '--link', root]

  await expect(LinkedWorkerPreferences.getLinkedWorkerPreferences()).resolves.toEqual({
    'develop.mainAreaWorkerPath': join(root, 'dist', 'mainAreaWorkerMain.js'),
  })
})

test('getLinkedWorkerPreferences - resolves the simple browser worker package', async () => {
  const root = await createPackage({
    main: 'dist/simpleBrowserViewWorkerMain.js',
    name: '@lvce-editor/simple-browser-view',
  })
  process.argv = [...originalArgv, '--link', root]

  await expect(LinkedWorkerPreferences.getLinkedWorkerPreferences()).resolves.toEqual({
    'develop.simpleBrowserWorkerPath': join(root, 'dist', 'simpleBrowserViewWorkerMain.js'),
  })
})

test('getLinkedWorkerPreferences - resolves a linked worker file URI', async () => {
  const root = await createPackage({
    main: 'dist/mainAreaWorkerMain.js',
    name: '@lvce-editor/main-area-worker',
  })
  process.argv = [...originalArgv, `--link=${pathToFileURL(root).href}`]

  await expect(LinkedWorkerPreferences.getLinkedWorkerPreferences()).resolves.toEqual({
    'develop.mainAreaWorkerPath': join(root, 'dist', 'mainAreaWorkerMain.js'),
  })
})

test('getLinkedWorkerPreferences - resolves a linked renderer process package', async () => {
  const root = await createPackage({
    main: 'dist/rendererProcessMain.js',
    name: '@lvce-editor/renderer-process',
  })
  await writeFile(join(root, 'dist', 'sessionReplayWorkerMain.js'), '')
  process.argv = [...originalArgv, '--link', root]

  await expect(LinkedWorkerPreferences.getLinkedWorkerPreferences()).resolves.toEqual({
    'develop.rendererProcessPath': join(root, 'dist', 'rendererProcessMain.js'),
    'develop.sessionReplayWorkerPath': join(root, 'dist', 'sessionReplayWorkerMain.js'),
  })
})

test('getLinkedWorkerPreferences - does not treat the renderer process main as the session replay worker', async () => {
  const root = await createPackage({
    main: 'dist/rendererProcessMain.js',
    name: '@lvce-editor/renderer-process',
  })
  process.argv = [...originalArgv, '--link', root]

  await expect(LinkedWorkerPreferences.getLinkedWorkerPreferences()).resolves.toEqual({
    'develop.rendererProcessPath': join(root, 'dist', 'rendererProcessMain.js'),
  })
})

test('getLinkedWorkerPreferences - ignores extension and unknown packages', async () => {
  const extensionRoot = await mkdtemp(join(tmpdir(), 'linked-extension-'))
  const unknownRoot = await createPackage({
    main: 'dist/unknownWorkerMain.js',
    name: '@lvce-editor/unknown-worker',
  })
  process.argv = [...originalArgv, '--link', extensionRoot, '--link', unknownRoot]

  await expect(LinkedWorkerPreferences.getLinkedWorkerPreferences()).resolves.toEqual({})
})
