import { execFile } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const cloudsmithRepo = 'lvce-editor/lvce-editor-2'
const keepCount = 5
const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const packageId = /^[a-zA-Z0-9_-]+$/
const architectures = ['amd64', 'arm64']
const filename = (version, arch) => `lvce-v${version}_${arch}.deb`
const compareVersions = new Intl.Collator('en', { numeric: true }).compare

const isReleasePackage = (pkg) =>
  `${pkg.namespace}/${pkg.repository}` === cloudsmithRepo &&
  pkg.format === 'deb' &&
  pkg.name === 'lvce' &&
  pkg.distro?.slug === 'any-distro' &&
  pkg.distro_version?.slug === 'any-version' &&
  stableVersion.test(pkg.version) &&
  architectures.some((arch) => pkg.filename === filename(pkg.version, arch))

// Returns why a version older than the kept set must stay, or undefined when it may be pruned.
const getSkipReason = (packagesForVersion) => {
  if (packagesForVersion.some((pkg) => pkg.tags?.version?.includes('latest'))) return 'has the latest tag'
  if (packagesForVersion.some((pkg) => !pkg.is_sync_completed)) return 'sync not completed'
  if (packagesForVersion.some((pkg) => typeof pkg.slug_perm !== 'string' || !packageId.test(pkg.slug_perm))) {
    return 'invalid package id'
  }
  return undefined
}

export const planPrune = (packages) => {
  const packagesByVersion = Map.groupBy(packages.filter(isReleasePackage), (pkg) => pkg.version)
  const versions = [...packagesByVersion.keys()].sort(compareVersions).reverse()
  const kept = versions.filter((version) =>
    architectures.every((arch) =>
      packagesByVersion.get(version).some((pkg) => pkg.is_sync_completed && pkg.filename === filename(version, arch)),
    ),
  ).slice(0, keepCount)
  const candidates = []
  const skipped = []
  if (kept.length < keepCount) return { kept, candidates, skipped }

  const oldestKept = kept.at(-1)
  for (const version of versions.slice(versions.indexOf(oldestKept) + 1)) {
    const packagesForVersion = packagesByVersion.get(version)
    const reason = getSkipReason(packagesForVersion)
    if (reason) {
      skipped.push({ version, reason })
    } else {
      candidates.push(...packagesForVersion)
    }
  }
  return { kept, candidates, skipped }
}

const runCommand = async (command, args) => {
  const { stdout } = await execFileAsync(command, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  return stdout
}

export const pruneReleases = async ({ apply, run = runCommand, log = console.log }) => {
  const { data: packages } = JSON.parse(await run('cloudsmith', [
    'list', 'packages', cloudsmithRepo, '--page-all', '--output-format', 'json',
    '--query', 'name:^lvce$ AND format:deb',
  ]))
  const { kept, candidates, skipped } = planPrune(packages)
  log(`Keeping the latest complete Cloudsmith releases: ${kept.join(', ')}`)
  if (skipped.length) {
    log(`Keeping releases that cannot be pruned yet: ${skipped.map(({ version, reason }) => `${version} (${reason})`).join(', ')}`)
  }
  const size = candidates.reduce((bytes, pkg) => bytes + pkg.size, 0) / 1024 ** 3
  log(`${apply ? 'Pruning' : 'Would prune'} ${candidates.length} Debian packages (${size.toFixed(2)} GiB).`)
  for (const pkg of candidates) {
    if (apply) await run('cloudsmith', ['delete', '--yes', `${cloudsmithRepo}/${pkg.slug_perm}`])
    log(`${apply ? 'Pruned' : 'Would prune'} ${pkg.filename} (${pkg.slug_perm})`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (args.length > 1 || (args.length === 1 && args[0] !== '--apply')) {
    throw new Error('Usage: node scripts/prune-cloudsmith-releases.mjs [--apply]')
  }
  await pruneReleases({ apply: args[0] === '--apply' })
}
