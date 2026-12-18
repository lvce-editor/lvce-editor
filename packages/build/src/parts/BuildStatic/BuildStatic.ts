import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import * as BundleCss from '../BundleCss/BundleCss.ts'
import * as BundleRendererProcess from '../BundleRendererProcess/BundleRendererProcess.ts'
import * as BundleInProcessWorkers from '../BundleInProcessWorkers/BundleInProcessWorkers.ts'
import * as BundleWorkers from '../BundleWorkers/BundleWorkers.ts'
import { applicationPagePreloadWorkers, applicationPageRoutes } from '../../../../shared-process/src/parts/PageWorkerPreloads/PageWorkerPreloads.js'
import * as AddRuntimeConfigToIndexHtml from '../AddRuntimeConfigToIndexHtml/AddRuntimeConfigToIndexHtml.ts'
import * as CommitHash from '../CommitHash/CommitHash.ts'
import * as Console from '../Console/Console.ts'
import * as Copy from '../Copy/Copy.ts'
import * as CopyFiraCode from '../CopyFiraCode/CopyFiraCode.ts'
import * as CodiconsPath from '../CodiconsPath/CodiconsPath.ts'
import * as CopySourceFiles from '../CopySourceFiles/CopySourceFiles.ts'
import * as GetCommitDate from '../GetCommitDate/GetCommitDate.ts'
import * as GetAllExtensionsJson from '../GetAllExtensionsJson/GetAllExtensionsJson.ts'
import * as GetIconThemeEtag from '../GetIconThemeEtag/GetIconThemeEtag.ts'
import * as IsEnoentError from '../IsEnoentError/IsEnoentError.ts'
import { isWebCompatibleExtension } from '../IsWebCompatibleExtension/IsWebCompatibleExtension.ts'
import * as JsonFile from '../JsonFile/JsonFile.ts'
import * as Mkdir from '../Mkdir/Mkdir.ts'
import * as Path from '../Path/Path.ts'
import * as Platform from '../Platform/Platform.ts'
import * as Process from '../Process/Process.ts'
import * as ReadDir from '../ReadDir/ReadDir.ts'
import * as Remove from '../Remove/Remove.ts'
import * as RemoveSourceMaps from '../RemoveSourceMaps/RemoveSourceMaps.ts'
import * as Replace from '../Replace/Replace.ts'
import * as StaticContentSecurityPolicy from '../StaticContentSecurityPolicy/StaticContentSecurityPolicy.ts'
import * as TranspileFiles from '../TranspileFiles/TranspileFiles.ts'
import * as Version from '../Version/Version.ts'
import * as WriteFile from '../WriteFile/WriteFile.ts'

const copyRendererProcessFiles = async ({ commitHash }) => {
  await BundleRendererProcess.bundleRendererProcess({
    cachePath: `packages/build/.tmp/dist/${commitHash}/packages/renderer-process`,
  })
}

const copyExtensionHostSubWorkerFiles = async ({ commitHash }) => {
  // workaround for firefox module worker bug: Error: Dynamic module import is disabled or not supported in this context
}

const copyTestWorkerFiles = async ({ commitHash }) => {
  // await Copy.copy({
  //   from: 'packages/terminal-worker/src',
  //   to: `packages/build/.tmp/dist/${commitHash}/packages/terminal-worker/src`,
  // })
}

const copyAuthCallbackFile = async () => {
  await Copy.copyFile({
    from: 'static/auth/callback.html',
    to: 'packages/build/.tmp/dist/auth/callback.html',
  })
  await Replace.replace({
    path: 'packages/build/.tmp/dist/auth/callback.html',
    occurrence: '/* CALLBACK_RETURN_URL_HELPER */',
    replacement: await readFile('static/auth/callback.js', 'utf8'),
  })
}

const copyStaticFiles = async ({ pathPrefix, ignoreIconTheme, commitHash }) => {
  await Copy.copy({
    from: 'packages/renderer-worker/node_modules/@lvce-editor/accounts-view',
    to: `packages/build/.tmp/dist/${commitHash}/packages/renderer-worker/node_modules/@lvce-editor/accounts-view`,
    dereference: true,
  })
  await Copy.copy({
    from: 'static/lib-css',
    to: `packages/build/.tmp/dist/${commitHash}/lib-css`,
  })
  await Copy.copy({
    from: 'static/config',
    to: `packages/build/.tmp/dist/${commitHash}/config`,
  })
  await Copy.copy({
    from: 'static/js',
    to: `packages/build/.tmp/dist/${commitHash}/static/js`,
  })
  await Copy.copy({
    from: 'static/js',
    to: `packages/build/.tmp/dist/${commitHash}/js`,
  })
  await Copy.copyFile({
    from: 'static/favicon.ico',
    to: `packages/build/.tmp/dist/favicon.ico`,
  })
  await CopyFiraCode.copyFiraCode(`packages/build/.tmp/dist/${commitHash}/fonts`)
  await Copy.copy({
    from: 'static/sounds',
    to: `packages/build/.tmp/dist/sounds`,
  })
  await Copy.copyFile({
    from: 'static/manifest.json',
    to: `packages/build/.tmp/dist/${commitHash}/manifest.json`,
  })
  await Replace.replace({
    path: `packages/build/.tmp/dist/${commitHash}/manifest.json`,
    occurrence: '/icons',
    replacement: `${pathPrefix}/${commitHash}/icons`,
  })
  if (pathPrefix) {
    await Replace.replace({
      path: `packages/build/.tmp/dist/${commitHash}/manifest.json`,
      occurrence: '"start_url": "/"',
      replacement: `"start_url": "${pathPrefix}/"`,
    })
    await Replace.replace({
      path: `packages/build/.tmp/dist/${commitHash}/manifest.json`,
      occurrence: '"scope": "/"',
      replacement: `"scope": "${pathPrefix}/"`,
    })
  }
  await Copy.copyFile({
    from: 'static/index.html',
    to: `packages/build/.tmp/dist/index.html`,
  })
  await copyAuthCallbackFile()
  await Replace.replace({
    path: `packages/build/.tmp/dist/index.html`,
    occurrence: '282e2f" />',
    replacement: `282e2f" />
    <meta http-equiv="Content-Security-Policy" content="${StaticContentSecurityPolicy.staticContentSecurityPolicy}">`,
  })
  if (pathPrefix) {
    await Replace.replace({
      path: `packages/build/.tmp/dist/index.html`,
      occurrence: '/manifest.json',
      replacement: `${pathPrefix}/${commitHash}/manifest.json`,
    })
    await Replace.replace({
      path: `packages/build/.tmp/dist/index.html`,
      occurrence: '</title>',
      replacement: `</title>
    <link rel="shortcut icon" type="image/x-icon" href="${pathPrefix}/favicon.ico">`,
    })
  }
  await Replace.replace({
    path: `packages/build/.tmp/dist/index.html`,
    occurrence: '/packages/renderer-worker/node_modules/@lvce-editor/renderer-process/dist/rendererProcessMain.js',
    replacement: `${pathPrefix}/${commitHash}/packages/renderer-process/dist/rendererProcessMain.js`,
  })
  await Replace.replace({
    path: `packages/build/.tmp/dist/index.html`,
    occurrence: '/icons',
    replacement: `${pathPrefix}/${commitHash}/icons`,
  })
  await Replace.replace({
    path: `packages/build/.tmp/dist/index.html`,
    occurrence: '/css',
    replacement: `${pathPrefix}/${commitHash}/css`,
  })
  await AddRuntimeConfigToIndexHtml.addRuntimeConfigToIndexHtml({
    path: `packages/build/.tmp/dist/index.html`,
    platform: 'web',
    assetDir: `${pathPrefix}/${commitHash}`,
  })
  for (const route of applicationPageRoutes) {
    const dir = `packages/build/.tmp/dist/${route}`
    const path = `${dir}/index.html`
    await Mkdir.mkdir(dir)
    await Copy.copyFile({
      from: 'packages/build/.tmp/dist/index.html',
      to: path,
    })
    await AddRuntimeConfigToIndexHtml.addRuntimeConfigToIndexHtml({
      path,
      platform: 'web',
      assetDir: `${pathPrefix}/${commitHash}`,
      preloadWorkers: applicationPagePreloadWorkers,
    })
  }
  await BundleCss.bundleCss({
    outDir: `packages/build/.tmp/dist/${commitHash}/css`,
    assetDir: `${pathPrefix}/${commitHash}`,
    pathPrefix,
  })
  await copyIcons(`packages/build/.tmp/dist/${commitHash}/icons`)
  const themes = await getThemeNames()
  for (const item of themes) {
    await Copy.copy({
      from: `extensions/${item}`,
      to: `packages/build/.tmp/dist/${commitHash}/extensions/${item}`,
    })
  }
  if (!ignoreIconTheme) {
    await Copy.copy({
      from: 'extensions/builtin.vscode-icons',
      to: `packages/build/.tmp/dist/${commitHash}/extensions/builtin.vscode-icons`,
    })
  }
}

const copyIcons = async (to) => {
  await Copy.copy({
    from: CodiconsPath.codiconsIconsPath,
    to,
  })
  const codiconNames = await readdir(CodiconsPath.codiconsIconsPath)
  await Copy.copy({
    from: 'static/icons',
    to,
    ignore: codiconNames,
  })
}

const getThemeNames = async () => {
  const extensionPath = Path.absolute('extensions')
  const extensions = await readdir(extensionPath)
  const themes = extensions.filter(isTheme)
  return themes
}

const getAbsolutePath = (extensionName) => {
  return `extensions/${extensionName}/extension.json`
}

const exists = (path) => {
  return existsSync(path)
}

const bundleExtensionsJson = async ({ commitHash, pathPrefix }) => {
  const allContent = await GetAllExtensionsJson.getAllExtensionsJson({ pathPrefix, commitHash })
  const outPath = Path.absolute(`packages/build/.tmp/dist/${commitHash}/config/extensions.json`)
  await JsonFile.writeJson({ to: outPath, value: allContent })
}

const bundleWebViewFiles = async ({ commitHash, pathPrefix }) => {
  const extensionPath = Path.absolute('extensions')
  const extensionNames = await readdir(extensionPath)
  const extensionPaths = extensionNames.map(getAbsolutePath)
  const existingExtensionPaths = extensionPaths.filter(exists)
  const extensions = await Promise.all(existingExtensionPaths.map(JsonFile.readJson))

  // TODO this might not be needed, only load the webExtensions.json file
  // which include information about all
  // - color themes
  // - languages
  // - webviews
  // - extension activation events
  const getWebViews = (extension) => {
    const getWebView = (webView) => {
      return {
        ...webView,
        remotePath: `${pathPrefix}/${commitHash}/extensions/${extension.id}`,
      }
    }
    const webViews = extension.webViews || []
    return webViews.map(getWebView)
  }
  const webViews = extensions.flatMap(getWebViews)
  await JsonFile.writeJson({
    to: `packages/build/.tmp/dist/${commitHash}/config/webViews.json`,
    value: webViews,
  })
}

const applyJsOverrides = async ({ pathPrefix, commitHash }) => {}

const addRobotsTxt = async () => {
  await WriteFile.writeFile({
    to: `packages/build/.tmp/dist/robots.txt`,
    content: `User-agent: *
Disallow: /
`,
  })
}

const addVersionFile = async ({ commitHash }) => {
  const commitMessage = await CommitHash.getCommitMessage()
  await JsonFile.writeJson({
    to: `packages/build/.tmp/dist/version`,
    value: {
      version: commitHash,
      commitMessage,
    },
  })
}

const isTheme = (extensionName) => {
  return extensionName.startsWith('builtin.theme')
}

const isLanguageFeatures = (extensionName) => {
  return extensionName.startsWith('builtin.language-features')
}

const getThemeName = (extensionName) => {
  return extensionName.slice('builtin.theme-'.length)
}

const copyColorThemes = async ({ commitHash }) => {
  const allExtensions = await readdir(Path.absolute('extensions'))
  const themeExtensions = allExtensions.filter(isTheme)
  const themes = themeExtensions.map(getThemeName)
  for (const theme of themes) {
    await Copy.copyFile({
      from: `extensions/builtin.theme-${theme}/color-theme.json`,
      to: `packages/build/.tmp/dist/${commitHash}/themes/${theme}.json`,
    })
  }
  await JsonFile.writeJson({
    to: `packages/build/.tmp/dist/${commitHash}/config/themes.json`,
    value: themes,
  })
}

const copyWebLangugageFeaturesExtensions = async ({ commitHash, pathPrefix }) => {
  const allExtension = await readdir(Path.absolute('extensions'))
  const extensionsArray: any[] = []
  for (const extension of allExtension) {
    try {
      const manifest = await JsonFile.readJson(Path.absolute(`extensions/${extension}/extension.json`))
      extensionsArray.push({
        ...manifest,
        path: `${pathPrefix}/${commitHash}/extensions/${extension}`,
      })
    } catch (error) {
      if (IsEnoentError.isEnoentError(error)) {
        continue
      }
      throw error
    }
  }
  await JsonFile.writeJson({
    to: `packages/build/.tmp/dist/${commitHash}/config/extensions.json`,
    value: extensionsArray,
  })

  const languageFeatures = allExtension.filter(isLanguageFeatures)
  const webExtensions: any[] = []
  for (const languageFeature of languageFeatures) {
    let manifest
    try {
      manifest = await JsonFile.readJson(Path.absolute(`extensions/${languageFeature}/extension.json`))
    } catch (error) {
      if (IsEnoentError.isEnoentError(error)) {
        continue
      }
      throw error
    }
    if (!manifest.browser) {
      continue
    }
    await Copy.copy({
      from: `extensions/${languageFeature}`,
      to: `packages/build/.tmp/dist/${commitHash}/extensions/${languageFeature}`,
    })
    webExtensions.push({
      ...manifest,
      path: `${pathPrefix}/${commitHash}/extensions/${languageFeature}`,
      isWeb: true,
    })
  }
  // TODO remove this, all extensions are web extensions
  await JsonFile.writeJson({
    to: `packages/build/.tmp/dist/${commitHash}/config/webExtensions.json`,
    value: webExtensions,
  })
}

const isOther = (extension) => {
  if (extension.startsWith('builtin.language-features')) {
    return false
  }
  return true
}

const copyWebOtherExtensions = async ({ commitHash, pathPrefix }) => {
  const allExtension = await readdir(Path.absolute('extensions'))
  const otherExtensions = allExtension.filter(isOther)
  const webExtensions: any[] = []
  for (const extension of otherExtensions) {
    let manifest
    try {
      manifest = await JsonFile.readJson(Path.absolute(`extensions/${extension}/extension.json`))
    } catch (error) {
      if (IsEnoentError.isEnoentError(error)) {
        continue
      }
      throw error
    }
    if (!isWebCompatibleExtension(manifest)) {
      continue
    }
    const isLanguageBasics = extension.startsWith('builtin.language-basics')
    if (!manifest.browser && !isLanguageBasics) {
      continue
    }
    await Copy.copy({
      from: `extensions/${extension}`,
      to: `packages/build/.tmp/dist/${commitHash}/extensions/${extension}`,
    })
    if (manifest.browser || isLanguageBasics) {
      webExtensions.push({
        ...manifest,
        path: `${pathPrefix}/${commitHash}/extensions/${extension}`,
        isWeb: true,
      })
    }
  }
  const existingWebExtensions = await JsonFile.readJson(`packages/build/.tmp/dist/${commitHash}/config/webExtensions.json`)
  await JsonFile.writeJson({
    to: `packages/build/.tmp/dist/${commitHash}/config/webExtensions.json`,
    value: [...existingWebExtensions, ...webExtensions],
  })
}

const copyIconThemes = async ({ commitHash }) => {
  await Copy.copyFile({
    from: 'extensions/builtin.vscode-icons/icon-theme.json',
    to: `packages/build/.tmp/dist/${commitHash}/icon-themes/vscode-icons.json`,
  })
  await Replace.replace({
    path: `packages/build/.tmp/dist/${commitHash}/icon-themes/vscode-icons.json`,
    occurrence: '/icons',
    replacement: '/file-icons',
  })
}

const bundleJs = async ({ commitHash, platform, assetDir, version, date, product, iconThemeEtag, memoryOptimized }) => {
  const toRoot = `packages/build/.tmp/dist/${commitHash}`
  await BundleWorkers.bundleWorkers({
    commitHash,
    platform,
    assetDir,
    product,
    version,
    date,
    toRoot,
    iconThemeEtag,
    memoryOptimized,
  })
}

const generateTestOverviewHtml = (dirents) => {
  const pre = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Tests</title>
  </head>
  <body>
    <h1>Tests</h1>
    <p>Available Tests</p>
    <ul>
`
  let middle = ``
  // TODO properly escape name
  for (const dirent of dirents) {
    const name = dirent
    middle += `      <li><a href="./${name}.html">${name}</a></li>
`
  }

  const post = `    </ul>
  </body>
</html>
`
  return pre + middle + post
}

const getName = (dirent) => {
  return dirent.name.replace(/\.(js|ts)$/, '')
}
const isTestFile = (file) => {
  if (file.name.startsWith('_')) {
    return false
  }
  return file.name.endsWith('.js') || file.name.endsWith('.ts')
}

const getTestFiles = (testFilesRaw) => {
  return testFilesRaw.filter(isTestFile).map(getName)
}

const copyTestFiles = async ({ pathPrefix, commitHash }) => {
  await Copy.copy({
    from: 'packages/extension-host-worker-tests/src',
    to: `packages/build/.tmp/dist/${commitHash}/packages/extension-host-worker-tests/src`,
    ignore: ['videos'],
  })
  await TranspileFiles.transpileFiles(Path.absolute(`packages/build/.tmp/dist/${commitHash}/packages/extension-host-worker-tests/src`))
  if (existsSync(Path.absolute('packages/extension-host-worker-tests/fixtures'))) {
    await Copy.copy({
      from: 'packages/extension-host-worker-tests/fixtures',
      to: `packages/build/.tmp/dist/${commitHash}/packages/extension-host-worker-tests/fixtures`,
    })
  }

  const testFilesRaw = await ReadDir.readDirWithFileTypes('packages/extension-host-worker-tests/src')
  const testFiles = getTestFiles(testFilesRaw)
  const hashTestsPath = `packages/build/.tmp/dist/${commitHash}/tests`
  const rootTestsPath = `packages/build/.tmp/dist/tests`
  await Mkdir.mkdir(hashTestsPath)
  await Mkdir.mkdir(rootTestsPath)
  for (const testFile of testFiles) {
    await Copy.copyFile({
      from: `packages/build/.tmp/dist/index.html`,
      to: `${hashTestsPath}/${testFile}.html`,
    })
    await Copy.copyFile({
      from: `packages/build/.tmp/dist/index.html`,
      to: `${rootTestsPath}/${testFile}.html`,
    })
  }
  const testOverviewHtml = generateTestOverviewHtml(testFiles)
  await WriteFile.writeFile({
    to: `${hashTestsPath}/index.html`,
    content: testOverviewHtml,
  })
  await WriteFile.writeFile({
    to: `${rootTestsPath}/index.html`,
    content: testOverviewHtml,
  })
  if (pathPrefix) {
    await Replace.replace({
      path: `${rootTestsPath}/index.html`,
      occurrence: '</title>',
      replacement: `</title>
    <link rel="shortcut icon" type="image/x-icon" href="${pathPrefix}/favicon.ico">`,
    })
    await Replace.replace({
      path: `${hashTestsPath}/index.html`,
      occurrence: '</title>',
      replacement: `</title>
    <link rel="shortcut icon" type="image/x-icon" href="${pathPrefix}/favicon.ico">`,
    })
  }
}

const generatePlaygroundFileMap = async ({ commitHash }) => {
  const fileSet = new Set()

  // Add playground files (single level)
  const playgroundPath = Path.absolute(`packages/build/.tmp/dist/${commitHash}/playground`)
  try {
    const playgroundDirents = await ReadDir.readDirWithFileTypes(playgroundPath)
    const playgroundFiles = playgroundDirents.filter((dirent) => !dirent.isDirectory()).map((file) => `/playground/${file.name}`)
    playgroundFiles.forEach((file) => fileSet.add(file))
  } catch (error) {
    // Playground directory might not exist yet
  }

  // Add source files from playground (all git-tracked source files)
  const sourceBasePath = Path.absolute(`packages/build/.tmp/dist/${commitHash}/playground`)
  try {
    const { readdir } = await import('node:fs/promises')
    const sourceDirents = await readdir(sourceBasePath, { recursive: true, withFileTypes: true })
    for (const dirent of sourceDirents) {
      if (dirent.isFile()) {
        const relativePath = dirent.parentPath.replace(sourceBasePath, '')
        fileSet.add(`/playground${relativePath}/${dirent.name}`)
      }
    }
  } catch (error) {
    // Source directory might not exist yet
  }

  const files = Array.from(fileSet).sort()
  const fileMapPath = Path.absolute(`packages/build/.tmp/dist/${commitHash}/config/fileMap.json`)
  await JsonFile.writeJson({
    to: fileMapPath,
    value: files,
  })
}

const copyPlaygroundFiles = async ({ commitHash }) => {
  await Copy.copy({
    from: `packages/build/files/playground-source`,
    to: `packages/build/.tmp/dist/${commitHash}/playground`,
  })
  // Copy git-tracked source files to playground for browsing in the editor
  await CopySourceFiles.copySourceFiles(`packages/build/.tmp/dist/${commitHash}/playground`)
  await generatePlaygroundFileMap({ commitHash })
}

export const build = async ({ product, memoryOptimized = false }) => {
  const commitHash = await CommitHash.getCommitHash()
  const date = await GetCommitDate.getCommitDate(commitHash)
  const pathPrefix = Platform.getPathPrefix()
  const ignoreIconTheme = Process.argv.includes('--ignore-icon-theme')
  const assetDir = `${pathPrefix}/${commitHash}`
  const platform = 'web'
  const version = await Version.getVersion()
  const iconThemeEtag = ignoreIconTheme ? '' : await GetIconThemeEtag.getIconThemeEtag({ iconPath: '/file-icons' })

  Console.time('clean')
  await Remove.remove('packages/build/.tmp/dist')
  Console.timeEnd('clean')

  Console.time('copyStaticFiles')
  await copyStaticFiles({ pathPrefix, ignoreIconTheme, commitHash })
  Console.timeEnd('copyStaticFiles')

  if (memoryOptimized) {
    await BundleInProcessWorkers.removeInProcessPreloadWorkers([
      'packages/build/.tmp/dist/index.html',
      ...applicationPageRoutes.map((route) => `packages/build/.tmp/dist/${route}/index.html`),
    ])
  }

  Console.time('copyRendererProcessFiles')
  await copyRendererProcessFiles({ commitHash })
  Console.timeEnd('copyRendererProcessFiles')

  Console.time('copyExtensionHostSubWorkerFiles')
  await copyExtensionHostSubWorkerFiles({ commitHash })
  Console.timeEnd('copyExtensionHostSubWorkerFiles')

  Console.time('copyTestWorkerFiles')
  await copyTestWorkerFiles({ commitHash })
  Console.timeEnd('copyTestWorkerFiles')

  Console.time('applyJsOverrides')
  await applyJsOverrides({ pathPrefix, commitHash })
  Console.timeEnd('applyJsOverrides')

  Console.time('bundleJs')
  await bundleJs({ commitHash, platform, assetDir, version, date, product, iconThemeEtag, memoryOptimized })
  Console.timeEnd('bundleJs')

  Console.time('copyColorThemes')
  await copyColorThemes({ commitHash })
  Console.timeEnd('copyColorThemes')

  Console.time('copyWebLangugageFeaturesExtensions')
  await copyWebLangugageFeaturesExtensions({ commitHash, pathPrefix })
  Console.timeEnd('copyWebLangugageFeaturesExtensions')

  Console.time('copyWebOtherExtensions')
  await copyWebOtherExtensions({ commitHash, pathPrefix })
  Console.timeEnd('copyWebOtherExtensions')

  // Builtin extension dist files can reference .map files that are not shipped; drop those references.
  await RemoveSourceMaps.removeSourceMappingUrls(`packages/build/.tmp/dist/${commitHash}/extensions`)

  if (!ignoreIconTheme) {
    Console.time('copyIconThemes')
    await copyIconThemes({ commitHash })
    Console.timeEnd('copyIconThemes')
  }

  Console.time('bundleExtensionsJson')
  await bundleExtensionsJson({ commitHash, pathPrefix })
  Console.timeEnd('bundleExtensionsJson')

  Console.time('bundleWebViewFiles')
  await bundleWebViewFiles({ commitHash, pathPrefix })
  Console.timeEnd('bundleWebViewFiles')

  Console.time('addRobotsTxt')
  await addRobotsTxt()
  Console.timeEnd('addRobotsTxt')

  Console.time('copyTestFiles')
  await copyTestFiles({ pathPrefix, commitHash })
  Console.timeEnd('copyTestFiles')

  Console.time('addVersionFile')
  await addVersionFile({ commitHash })
  Console.timeEnd('addVersionFile')

  Console.time('copyPlaygroundFiles')
  await copyPlaygroundFiles({ commitHash })
  Console.timeEnd('copyPlaygroundFiles')

  // console.time('removeUnusedThings')
  // await removeUnusedThings()
  // console.timeEnd('removeUnusedThings')
}
