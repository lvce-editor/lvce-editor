import { expect, test } from '@jest/globals'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const testPosix = process.platform === 'win32' ? test.skip : test
const scriptPath = fileURLToPath(new URL('../scripts/github-actions/notarize-macos-dmg.sh', import.meta.url))

// Stub xcrun, while running the real notarization script.
const harness = `
function xcrun() {
  echo "$1 $2" >> "$CALLS"
  case "$1 $2" in
    'notarytool submit')
      echo 'Submission ID received'
      echo '  id: test-id'
      if [[ -n "$SUBMIT_STATUS" ]]; then
        echo "Current status: $SUBMIT_STATUS....Processing complete"
        echo '  id: test-id'
        echo "  status: $SUBMIT_STATUS"
      fi
      return "$SUBMIT_EXIT_CODE"
      ;;
    'notarytool log')
      echo "log for $3: Team is not yet configured for notarization"
      return "$LOG_EXIT_CODE"
      ;;
  esac
}
source "$@"
`

const notarize = async (submitStatus: string, submitExitCode = 0, logExitCode = 0) => {
  const root = await mkdtemp(join(tmpdir(), 'notarize-macos-dmg-'))
  try {
    const dmg = join(root, 'fixture.dmg')
    const calls = join(root, 'calls')
    await writeFile(dmg, '')
    const result = await execFileAsync('bash', ['-c', harness, 'notarize-macos-dmg', scriptPath, dmg], {
      env: {
        ...process.env,
        APPLE_API_ISSUER: 'issuer',
        APPLE_API_KEY: 'key',
        APPLE_API_KEY_ID: 'key-id',
        CALLS: calls,
        LOG_EXIT_CODE: `${logExitCode}`,
        SUBMIT_EXIT_CODE: `${submitExitCode}`,
        SUBMIT_STATUS: submitStatus,
      },
    }).then(
      ({ stderr }) => ({ code: 0, stderr }),
      (error) => ({ code: error.code, stderr: error.stderr }),
    )
    return {
      ...result,
      calls: (await readFile(calls, 'utf8')).trim().split('\n'),
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

testPosix('staples an accepted dmg', async () => {
  expect(await notarize('Accepted')).toEqual({
    calls: ['notarytool submit', 'stapler staple'],
    code: 0,
    stderr: '',
  })
})

testPosix.each(['Invalid', 'Rejected'])('prints the notary log instead of stapling when the status is %s', async (status) => {
  const { calls, code, stderr } = await notarize(status)
  expect(code).toBe(1)
  expect(calls).toEqual(['notarytool submit', 'notarytool log'])
  expect(stderr).toContain(`status: ${status}`)
  expect(stderr).toContain('log for test-id: Team is not yet configured for notarization')
})

testPosix('fails without stapling when the submission fails', async () => {
  const { calls, code, stderr } = await notarize('', 69)
  expect(code).toBe(1)
  expect(calls).toEqual(['notarytool submit', 'notarytool log'])
  expect(stderr).toContain('status: unknown, notarytool exit code: 69')
})

testPosix('fails when the notary log is unavailable', async () => {
  const { code, stderr } = await notarize('Rejected', 0, 1)
  expect(code).toBe(1)
  expect(stderr).toContain('The notary log could not be fetched')
})
