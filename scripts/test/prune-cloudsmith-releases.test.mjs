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
const latestVersions = ['0.11.0', '0.10.11', '0.10.10', '0.10.9', '0.9.9']
const latest = latestVersions.flatMap(pair)

test('keeps both architectures of the five highest complete versions and newer partial releases', () => {
  const old = pair('0.9.8')
  const newerPartial = deb('0.12.0', 'arm64')
  const wrongDistro = { ...old[0], distro_version: { slug: 'bookworm' }, slug_perm: 'other-distro' }
  const anotherRepo = { ...old[1], repository: 'other-repo', slug_perm: 'other-repo' }
  const plan = planPrune([old[0], ...latest, wrongDistro, old[1], newerPartial, anotherRepo])
  assert.deepEqual(plan.kept, latestVersions)
  assert.deepEqual(plan.candidates, old)
  assert.deepEqual(plan.skipped, [])
})

test('prunes older versions without a GitHub backup, including single-architecture leftovers', () => {
  const missingBackup = pair('0.9.8')
  const singleArch = deb('0.9.7', 'arm64')
  const plan = planPrune([...latest, ...missingBackup, singleArch])
  assert.deepEqual(plan.candidates, [...missingBackup, singleArch])
  assert.deepEqual(plan.skipped, [])
})

test('keeps versions with the latest tag, incomplete sync or an unsafe package id and reports why', () => {
  const protectedPair = pair('0.9.8')
  protectedPair[0].tags = { version: ['latest'] }
  const syncing = pair('0.9.7')
  syncing[1].is_sync_completed = false
  const unsafeId = pair('0.9.6')
  unsafeId[0].slug_perm = 'bad id'
  const plan = planPrune([...latest, ...protectedPair, ...syncing, ...unsafeId])
  assert.deepEqual(plan.candidates, [])
  assert.deepEqual(plan.skipped, [
    { version: '0.9.8', reason: 'has the latest tag' },
    { version: '0.9.7', reason: 'sync not completed' },
    { version: '0.9.6', reason: 'invalid package id' },
  ])
})

test('can finish pruning a partial deletion and keeps the feed intact when fewer than five versions are complete', () => {
  const old = pair('0.9.8')
  const remaining = old[1]
  assert.deepEqual(planPrune([...latest, remaining]).candidates, [remaining])
  assert.deepEqual(planPrune([...latest.slice(0, 7), ...old]).candidates, [])
})

test('defaults to a dry run, never calls GitHub and deletes only verified permanent package IDs in apply mode', async () => {
  const old = pair('0.9.8')
  const deletes = []
  const commands = []
  const run = async (command, args) => {
    commands.push(command)
    if (args[0] === 'list') return JSON.stringify({ data: [...latest, ...old] })
    deletes.push(args)
  }
  await pruneReleases({ run, log: () => {} })
  assert.deepEqual(deletes, [])
  await pruneReleases({ apply: true, run, log: () => {} })
  assert.deepEqual(deletes, old.map((pkg) => ['delete', '--yes', `lvce-editor/lvce-editor-2/${pkg.slug_perm}`]))
  assert.deepEqual([...new Set(commands)], ['cloudsmith'])
})
