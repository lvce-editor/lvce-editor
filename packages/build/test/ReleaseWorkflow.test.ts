import { readFile } from 'node:fs/promises'
import { expect, test } from '@jest/globals'

test('release workflow does not publish the retired extension host helper process', async () => {
  const releaseWorkflowUrl = new URL('../../../.github/workflows/release.yml', import.meta.url)
  const releaseWorkflow = await readFile(releaseWorkflowUrl, 'utf8')

  expect(releaseWorkflow).not.toContain('extension-host-helper-process')
})

test('release workflow publishes the memory optimized deb without blocking the release', async () => {
  const releaseWorkflowUrl = new URL('../../../.github/workflows/release.yml', import.meta.url)
  const releaseWorkflow = await readFile(releaseWorkflowUrl, 'utf8')
  const job = releaseWorkflow.slice(releaseWorkflow.indexOf('  build-memory-optimized-deb:'), releaseWorkflow.indexOf('  publish-packages:'))

  expect(job).toContain('continue-on-error: true')
  expect(job).toContain('npm run build:electron:deb:x64 -- --product=lvce --memory-optimized')
  expect(job).toContain('lvce-memory-optimized-${{ needs.create-release.outputs.rg_version }}_amd64.deb')
  expect(releaseWorkflow).toContain(
    "needs: ['create-release', 'build-release', 'build-memory-optimized-deb', 'build-memory-optimized-dmg', 'publish-packages', 'publish-cloudsmith']",
  )
  expect(releaseWorkflow).toContain(
    "if: ${{ !cancelled() && needs.create-release.result == 'success' && needs.build-release.result == 'success' && needs.publish-packages.result == 'success' && needs.publish-cloudsmith.result == 'success' }}",
  )
})

test('release workflow publishes a signed memory optimized macOS dmg without blocking the release', async () => {
  const releaseWorkflowUrl = new URL('../../../.github/workflows/release.yml', import.meta.url)
  const releaseWorkflow = await readFile(releaseWorkflowUrl, 'utf8')
  const job = releaseWorkflow.slice(releaseWorkflow.indexOf('  build-memory-optimized-dmg:'), releaseWorkflow.indexOf('  publish-packages:'))

  expect(job).toContain('runs-on: macos-26')
  expect(job).toContain('continue-on-error: true')
  expect(job).toContain('prepare-macos-signing.sh required')
  expect(job).toContain('npm run build:electron:mac:arm64 -- --product=lvce --memory-optimized')
  expect(job).toContain('notarize-macos-dmg.sh')
  expect(job).toContain(
    'verify-macos-dmg.sh packages/build/.tmp/releases/lvce-arm64.dmg lvce packages/shared-process/dist-memory-optimized/mainProcessMain.js',
  )
  expect(job).toContain('lvce-memory-optimized-${{ needs.create-release.outputs.rg_version }}_arm64.dmg')
  // The publish condition does not depend on the experimental job.
  const publishRelease = releaseWorkflow.slice(releaseWorkflow.indexOf('  publish-release:'), releaseWorkflow.indexOf('  prune-cloudsmith:'))
  expect(publishRelease).not.toContain('needs.build-memory-optimized-dmg.result')
})

test('release workflow keeps the regular macOS dmg for the auto updater', async () => {
  const releaseWorkflowUrl = new URL('../../../.github/workflows/release.yml', import.meta.url)
  const releaseWorkflow = await readFile(releaseWorkflowUrl, 'utf8')
  const buildRelease = releaseWorkflow.slice(releaseWorkflow.indexOf('  build-release:'), releaseWorkflow.indexOf('  build-memory-optimized-deb:'))

  expect(buildRelease).toContain('lvce-${{ needs.create-release.outputs.rg_version }}_arm64.dmg')
  expect(buildRelease).not.toContain('--memory-optimized')
})
