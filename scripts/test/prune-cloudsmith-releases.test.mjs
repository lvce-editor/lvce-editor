import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planPrune, pruneReleases } from '../prune-cloudsmith-releases.mjs'

const deb = (version, arch) => ({
  namespace: 'lvce-editor',
  repository: 'lvce-editor-2',
  format: 'deb',
  name: 'lvce',
  distro: { slug: 'any-distro' },
  distro_version: { slug: 'any-version' },
  version,
  filename: `lvce-v${version}_${arch}.deb`,
  slug_perm: `pkg-${version.replaceAll('.', '-')}-${arch}`,
  size: 100,
  checksum_sha256: 'a'.repeat(64),
  is_sync_completed: true,
})

const pair = (version) => [deb(version, 'amd64'), deb(version, 'arm64')]
const release = (packages) => ({
  tag: `v${packages[0].version}`,
  assets: packages.map((pkg) => ({ name: pkg.filename, size: pkg.size, digest: `sha256:${pkg.checksum_sha256}` })),
})
const latestVersions = ['0.11.0', '0.10.11', '0.10.10', '0.10.9', '0.9.9']
const latest = latestVersions.flatMap(pair)

test('keeps both architectures of the five highest complete versions and newer partial releases', () => {
  const old = pair('0.9.8')
  const newerPartial = deb('0.12.0', 'arm64')
  const wrongDistro = { ...old[0], distro_version: { slug: 'bookworm' }, slug_perm: 'other-distro' }
  const anotherRepo = { ...old[1], repository: 'other-repo', slug_perm: 'other-repo' }
  const plan = planPrune([old[0], ...latest, wrongDistro, old[1], newerPartial, anotherRepo], [release(old)])
  assert.deepEqual(plan.kept, latestVersions)
  assert.deepEqual(plan.candidates, old)
})

test('keeps both architectures when a GitHub backup is missing or differs and protects the latest tag', () => {
  const missing = pair('0.9.8')
  const different = pair('0.9.7')
  const protectedPair = pair('0.9.6')
  protectedPair[0].tags = { version: ['latest'] }
  const changedRelease = release(different)
  changedRelease.assets[1].digest = `sha256:${'b'.repeat(64)}`
  const plan = planPrune([...latest, ...missing, ...different, ...protectedPair], [
    release([missing[0]]),
    changedRelease,
    release(protectedPair),
  ])
  assert.deepEqual(plan.candidates, [])
  assert.deepEqual(plan.skipped, ['0.9.8', '0.9.7', '0.9.6'])
})

test('can finish pruning a partial deletion and keeps the feed intact when fewer than five versions are complete', () => {
  const old = pair('0.9.8')
  const remaining = old[1]
  assert.deepEqual(planPrune([...latest, remaining], [release(old)]).candidates, [remaining])
  assert.deepEqual(planPrune([...latest.slice(0, 7), ...old], [release(old)]).candidates, [])
})

test('defaults to a dry run and deletes only verified permanent package IDs in apply mode', async () => {
  const old = pair('0.9.8')
  const deletes = []
  const run = async (command, args) => {
    if (command === 'gh') return JSON.stringify(release(old))
    if (args[0] === 'list') return JSON.stringify({ data: [...latest, ...old] })
    deletes.push(args)
  }
  await pruneReleases({ run, log: () => {} })
  assert.deepEqual(deletes, [])
  await pruneReleases({ apply: true, run, log: () => {} })
  assert.deepEqual(deletes, old.map((pkg) => ['delete', '--yes', `lvce-editor/lvce-editor-2/${pkg.slug_perm}`]))
})
