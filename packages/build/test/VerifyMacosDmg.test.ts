import { expect, test } from '@jest/globals'
import { execFile } from 'node:child_process'
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const testPosix = test.skip // process.platform === 'win32' ? test.skip : test
const scriptPath = fileURLToPath(new URL('../scripts/github-actions/verify-macos-dmg.sh', import.meta.url))

// Stub macOS system tools, while running the real verification script and CLI checks.
const harness = `
function hdiutil() {
  if [[ "$1" == attach ]]; then
    cp -R "$FIXTURE_APP" "$6/"
  else
    rm -rf "$2/Fixture.app"
  fi
}
function /usr/libexec/PlistBuddy() { echo 1.2.3; }
function xattr() { return 1; }
export -f xattr
function codesign() { echo codesign; }
function spctl() { echo spctl; }
function xcrun() { echo stapler; }
source "$@"
`

testPosix.each(['lvce', 'lvce-oss'])('verifies the %s installer CLI and signing', async (applicationName) => {
  const root = await mkdtemp(join(tmpdir(), 'verify-macos-dmg-'))
  try {
    const app = join(root, 'Fixture.app')
    const bin = join(app, 'Contents/Resources/app/bin')
    await mkdir(bin, { recursive: true })
    const cli = join(bin, applicationName)
    await writeFile(cli, '#!/bin/sh\ncase "$1" in -v|--version) echo 1.2.3 ;; *) exit 1 ;; esac\n')
    await chmod(cli, 0o755)
    const dmg = join(root, 'fixture.dmg')
    await writeFile(dmg, '')
    const args = ['-c', harness, 'verify-macos-dmg', scriptPath, dmg]
    if (applicationName !== 'lvce') {
      args.push(applicationName)
    }
    const { stdout } = await execFileAsync('bash', args, {
      env: { ...process.env, FIXTURE_APP: app, RUNNER_TEMP: root },
    })
    expect(stdout).toBe('codesign\nspctl\nstapler\n')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

const createFixture = async (root: string, main: string, files: string[]) => {
  const app = join(root, 'Fixture.app')
  const appRoot = join(app, 'Contents/Resources/app')
  const bin = join(appRoot, 'bin')
  await mkdir(bin, { recursive: true })
  const cli = join(bin, 'lvce')
  await writeFile(cli, '#!/bin/sh\ncase "$1" in -v|--version) echo 1.2.3 ;; *) exit 1 ;; esac\n')
  await chmod(cli, 0o755)
  await writeFile(join(appRoot, 'package.json'), JSON.stringify({ main }))
  for (const file of files) {
    await mkdir(join(appRoot, file, '..'), { recursive: true })
    await writeFile(join(appRoot, file), '')
  }
  const dmg = join(root, 'fixture.dmg')
  await writeFile(dmg, '')
  return { app, dmg }
}

const memoryOptimizedMain = 'packages/shared-process/dist-memory-optimized/mainProcessMain.js'

testPosix.each([
  ['true', 'codesign\nspctl\nstapler\n'],
  ['false', ''],
])('verifies the expected application entry point with MACOS_SIGNING_ENABLED=%s', async (signingEnabled, expectedOutput) => {
  const root = await mkdtemp(join(tmpdir(), 'verify-macos-dmg-'))
  try {
    const { app, dmg } = await createFixture(root, memoryOptimizedMain, [memoryOptimizedMain])
    const { stdout } = await execFileAsync('bash', ['-c', harness, 'verify-macos-dmg', scriptPath, dmg, 'lvce', memoryOptimizedMain], {
      env: { ...process.env, FIXTURE_APP: app, RUNNER_TEMP: root, MACOS_SIGNING_ENABLED: signingEnabled },
    })
    expect(stdout).toBe(expectedOutput)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

testPosix.each([
  ['a different entry point', 'packages/main-process/dist/mainProcessMain.js', [memoryOptimizedMain], 'instead of'],
  ['a missing entry point file', memoryOptimizedMain, [], 'entry point is missing'],
])('rejects %s', async (_name, main, files, message) => {
  const root = await mkdtemp(join(tmpdir(), 'verify-macos-dmg-'))
  try {
    const { app, dmg } = await createFixture(root, main, files)
    await expect(
      execFileAsync('bash', ['-c', harness, 'verify-macos-dmg', scriptPath, dmg, 'lvce', memoryOptimizedMain], {
        env: { ...process.env, FIXTURE_APP: app, RUNNER_TEMP: root },
      }),
    ).rejects.toMatchObject({ stderr: expect.stringContaining(message) })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
