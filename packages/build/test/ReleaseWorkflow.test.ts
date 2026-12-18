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
    "needs: ['create-release', 'build-release', 'build-memory-optimized-deb', 'publish-packages', 'publish-cloudsmith']",
  )
  expect(releaseWorkflow).toContain(
    "if: ${{ !cancelled() && needs.create-release.result == 'success' && needs.build-release.result == 'success' && needs.publish-packages.result == 'success' && needs.publish-cloudsmith.result == 'success' }}",
  )
})
