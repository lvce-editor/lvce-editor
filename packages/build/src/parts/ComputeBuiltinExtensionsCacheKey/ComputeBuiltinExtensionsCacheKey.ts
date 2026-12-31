import * as ComputeCacheKey from '../ComputeCacheKey/ComputeCacheKey.ts'

const locations = [
  'packages/build/src/parts/ComputeBuiltinExtensionsCacheKey/ComputeBuiltinExtensionsCacheKey.ts',
  'packages/build/src/parts/DownloadBuiltinExtensions/DownloadBuiltinExtensions.ts',
  'packages/build/src/parts/DownloadBuiltinExtensions/builtinExtensions.json',
  'packages/build/src/parts/ComputeCacheKey/ComputeCacheKey.ts',
  // This extension is tracked in git, but it is inside the cached folder.
  // Without these files in the key, restoring the cache would replace it with an older version.
  'extensions/builtin.theme-slime/color-theme.json',
  'extensions/builtin.theme-slime/extension.json',
  'extensions/builtin.theme-slime/icon.png',
]

const main = async () => {
  const hash = await ComputeCacheKey.computeCacheKey(locations)
  process.stdout.write(hash)
}

main()
