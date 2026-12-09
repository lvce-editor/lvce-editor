import { describe, expect, test } from '@jest/globals'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { getStaticCommitHash, writeDebianMaintainerScripts } from '../src/parts/WriteDebianMaintainerScripts/WriteDebianMaintainerScripts.ts'

const execFileAsync = promisify(execFile)
const testLinux = process.platform === 'linux' ? test : test.skip

const applicationName = 'lvce'
const appPath = `usr/lib/${applicationName}/resources/app`

const createFixture = async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'lvce-debian-scripts-'))
  const root = join(tmp, 'root')
  const binPath = join(tmp, 'bin')
  const ownedFilesPath = join(tmp, 'owned-files.txt')
  const staticPath = join(root, appPath, 'static')
  const previousStaticPath = join(root, appPath, '.previous-static')
  await mkdir(staticPath, { recursive: true })
  await mkdir(binPath)
  await writeFile(ownedFilesPath, '')
  // The scripts only use dpkg-query to list the files of the installed package.
  await writeFile(join(binPath, 'dpkg-query'), `#!/bin/sh\ncat '${ownedFilesPath}'\n`)
  await chmod(join(binPath, 'dpkg-query'), 0o755)
  let installedCommitHash = ''

  const writeScripts = async (commitHash: string): Promise<string> => {
    const controlPath = join(tmp, `DEBIAN-${commitHash}`)
    await writeDebianMaintainerScripts({ applicationName, commitHash, controlPath })
    return controlPath
  }

  const run = async (controlPath: string, script: string, ...args: string[]): Promise<void> => {
    await execFileAsync(join(controlPath, script), args, {
      env: { ...process.env, DPKG_ROOT: root, PATH: `${binPath}:${process.env.PATH}` },
    })
  }

  // Like dpkg, replace the files of the installed version with those of the new version.
  const unpack = async (commitHash: string): Promise<void> => {
    if (installedCommitHash && installedCommitHash !== commitHash) {
      await rm(join(staticPath, installedCommitHash), { recursive: true, force: true })
    }
    await mkdir(join(staticPath, commitHash, 'packages'), { recursive: true })
    await writeFile(join(staticPath, commitHash, 'packages', 'worker.js'), `worker ${commitHash}`)
    await writeFile(join(staticPath, 'index.html'), `/${commitHash}/packages/worker.js`)
    const ownedFiles = [
      `/${appPath}/static`,
      `/${appPath}/static/index.html`,
      `/${appPath}/static/${commitHash}`,
      `/${appPath}/static/${commitHash}/packages`,
      `/${appPath}/static/${commitHash}/packages/worker.js`,
    ]
    await writeFile(ownedFilesPath, ownedFiles.join('\n') + '\n')
    installedCommitHash = commitHash
  }

  const install = async (commitHash: string): Promise<string> => {
    const controlPath = await writeScripts(commitHash)
    await run(controlPath, 'preinst', 'install')
    await unpack(commitHash)
    await run(controlPath, 'postinst', 'configure')
    return controlPath
  }

  // Runs the maintainer scripts in the order dpkg uses for an upgrade.
  const upgrade = async (commitHash: string): Promise<string> => {
    const controlPath = await writeScripts(commitHash)
    await run(controlPath, 'preinst', 'upgrade', '0.0.1')
    await unpack(commitHash)
    await run(controlPath, 'postinst', 'configure', '0.0.1')
    return controlPath
  }

  const listStatic = async (): Promise<string[]> => {
    const dirents = await readdir(staticPath)
    return dirents.sort()
  }

  const readWorker = (commitHash: string): Promise<string> => {
    return readFile(join(staticPath, commitHash, 'packages', 'worker.js'), 'utf8')
  }

  const dispose = async (): Promise<void> => {
    await rm(tmp, { recursive: true, force: true })
  }

  return { dispose, install, listStatic, previousStaticPath, readWorker, run, staticPath, unpack, upgrade, writeScripts }
}

describe('debian maintainer scripts', () => {
  test('writes executable scripts for the packaged commit hash', async () => {
    const tmp = await mkdtemp(join(tmpdir(), 'lvce-debian-scripts-'))
    try {
      await writeDebianMaintainerScripts({ applicationName, commitHash: 'abc1234', controlPath: tmp })
      for (const script of ['preinst', 'postinst', 'prerm', 'postrm']) {
        const path = join(tmp, script)
        const content = await readFile(path, 'utf8')
        expect(content.startsWith('#!/bin/bash\n')).toBe(true)
        expect(content).not.toContain('@@')
        if (process.platform !== 'win32') {
          expect((await stat(path)).mode & 0o777).toBe(0o755)
        }
      }
      const preinst = await readFile(join(tmp, 'preinst'), 'utf8')
      expect(preinst).toContain(`new_commit_hash='abc1234'`)
      expect(preinst).toContain(`dpkg-query --listfiles 'lvce'`)
    } finally {
      await rm(tmp, { recursive: true, force: true })
    }
  })

  test('finds the commit hash directory of the packaged static files', async () => {
    const tmp = await mkdtemp(join(tmpdir(), 'lvce-debian-static-'))
    try {
      await mkdir(join(tmp, 'css'))
      await writeFile(join(tmp, 'index.html'), '')
      await expect(getStaticCommitHash(tmp)).rejects.toThrow('found 0')
      await mkdir(join(tmp, 'abc1234'))
      expect(await getStaticCommitHash(tmp)).toBe('abc1234')
      await mkdir(join(tmp, 'def5678'))
      await expect(getStaticCommitHash(tmp)).rejects.toThrow('found 2')
    } finally {
      await rm(tmp, { recursive: true, force: true })
    }
  })

  testLinux('keeps the static files of the replaced version after an upgrade', async () => {
    const fixture = await createFixture()
    try {
      await fixture.install('aaaaaaa')
      expect(await fixture.listStatic()).toEqual(['aaaaaaa', 'index.html'])

      await fixture.upgrade('bbbbbbb')

      expect(await fixture.listStatic()).toEqual(['aaaaaaa', 'bbbbbbb', 'index.html'])
      expect(await fixture.readWorker('aaaaaaa')).toBe('worker aaaaaaa')
      expect(await fixture.readWorker('bbbbbbb')).toBe('worker bbbbbbb')
      expect(existsSync(fixture.previousStaticPath)).toBe(false)
    } finally {
      await fixture.dispose()
    }
  })

  testLinux('keeps only the static files of the previous version', async () => {
    const fixture = await createFixture()
    try {
      await fixture.install('aaaaaaa')
      await fixture.upgrade('bbbbbbb')
      const controlPath = await fixture.upgrade('ccccccc')

      expect(await fixture.listStatic()).toEqual(['bbbbbbb', 'ccccccc', 'index.html'])
      expect(await fixture.readWorker('bbbbbbb')).toBe('worker bbbbbbb')

      // Reconfiguring must not remove files that running windows may still use.
      await fixture.run(controlPath, 'postinst', 'configure', '0.0.2')
      expect(await fixture.listStatic()).toEqual(['bbbbbbb', 'ccccccc', 'index.html'])
    } finally {
      await fixture.dispose()
    }
  })

  testLinux('reinstalling the same commit keeps its files', async () => {
    const fixture = await createFixture()
    try {
      await fixture.install('aaaaaaa')
      await fixture.upgrade('bbbbbbb')
      await fixture.upgrade('bbbbbbb')

      expect(await fixture.listStatic()).toEqual(['aaaaaaa', 'bbbbbbb', 'index.html'])
    } finally {
      await fixture.dispose()
    }
  })

  testLinux('removing the package removes the kept static files', async () => {
    const fixture = await createFixture()
    try {
      await fixture.install('aaaaaaa')
      const controlPath = await fixture.upgrade('bbbbbbb')

      await fixture.run(controlPath, 'prerm', 'remove')

      expect(await fixture.listStatic()).toEqual(['bbbbbbb', 'index.html'])
    } finally {
      await fixture.dispose()
    }
  })

  testLinux('a failed upgrade discards the kept static files', async () => {
    const fixture = await createFixture()
    try {
      await fixture.install('aaaaaaa')
      const controlPath = await fixture.writeScripts('bbbbbbb')
      await fixture.run(controlPath, 'preinst', 'upgrade', '0.0.1')
      expect(existsSync(join(fixture.previousStaticPath, 'aaaaaaa', 'packages', 'worker.js'))).toBe(true)

      await fixture.run(controlPath, 'postrm', 'abort-upgrade', '0.0.1')

      expect(existsSync(fixture.previousStaticPath)).toBe(false)
      expect(await fixture.listStatic()).toEqual(['aaaaaaa', 'index.html'])
    } finally {
      await fixture.dispose()
    }
  })

  testLinux('the upgrade continues when the static files cannot be kept', async () => {
    const fixture = await createFixture()
    try {
      await fixture.install('aaaaaaa')
      await chmod(join(fixture.staticPath, '..'), 0o555)
      try {
        const controlPath = await fixture.writeScripts('bbbbbbb')
        await fixture.run(controlPath, 'preinst', 'upgrade', '0.0.1')
      } finally {
        await chmod(join(fixture.staticPath, '..'), 0o755)
      }
      expect(existsSync(fixture.previousStaticPath)).toBe(false)
    } finally {
      await fixture.dispose()
    }
  })
})
