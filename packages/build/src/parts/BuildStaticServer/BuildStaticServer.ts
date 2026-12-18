import { readFile, readdir } from 'fs/promises'
import * as BundleCss from '../BundleCss/BundleCss.ts'
import * as BundleWorkers from '../BundleWorkers/BundleWorkers.ts'
import * as BundledDependenciesSbom from '../BundledDependenciesSbom/BundledDependenciesSbom.ts'
import { applicationPagePreloadWorkers, applicationPageRoutes } from '../../../../shared-process/src/parts/PageWorkerPreloads/PageWorkerPreloads.js'
import * as AddRuntimeConfigToIndexHtml from '../AddRuntimeConfigToIndexHtml/AddRuntimeConfigToIndexHtml.ts'
import * as CodiconsPath from '../CodiconsPath/CodiconsPath.ts'
import * as Copy from '../Copy/Copy.ts'
import * as CopyFiraCode from '../CopyFiraCode/CopyFiraCode.ts'
import * as Path from '../Path/Path.ts'
import * as Remove from '../Remove/Remove.ts'
import * as RemoveSourceMaps from '../RemoveSourceMaps/RemoveSourceMaps.ts'
import * as Replace from '../Replace/Replace.ts'
import * as BundleJs from '../BundleJsRollup/BundleJsRollup.ts'
import * as GetStaticFiles from '../GetStaticFiles/GetStaticFiles.ts'
import * as GetIconThemeEtag from '../GetIconThemeEtag/GetIconThemeEtag.ts'
import * as Mkdir from '../Mkdir/Mkdir.ts'
import * as JsonFile from '../JsonFile/JsonFile.ts'

const copyStaticFiles = async ({ commitHash }) => {
  await Copy.copyFile({
    from: 'LICENSE',
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/LICENSE`,
  })
  await Copy.copy({
    from: 'static/config',
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/config`,
  })
  await Copy.copy({
    from: 'static/js',
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/js`,
  })
  await Copy.copy({
    from: 'static/lib-css',
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/lib-css`,
  })
  await Copy.copyFile({
    from: 'static/favicon.ico',
    to: `packages/build/.tmp/server/static-server/static/favicon.ico`,
  })
  await CopyFiraCode.copyFiraCode(`packages/build/.tmp/server/static-server/static/${commitHash}/fonts`)
  await Copy.copy({
    from: 'static/images',
    to: `packages/build/.tmp/server/static-server/static/images`,
  })
  await Copy.copy({
    from: 'static/sounds',
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/sounds`,
  })
  await Copy.copyFile({
    from: 'static/manifest.json',
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/manifest.json`,
  })
  await Replace.replace({
    path: `packages/build/.tmp/server/static-server/static/${commitHash}/manifest.json`,
    occurrence: '/icons',
    replacement: `/${commitHash}/icons`,
  })
  await Copy.copyFile({
    from: 'static/index.html',
    to: `packages/build/.tmp/server/static-server/static/index.html`,
  })
  await Copy.copyFile({
    from: 'static/auth/callback.html',
    to: 'packages/build/.tmp/server/static-server/static/auth/callback.html',
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/static/auth/callback.html',
    occurrence: '/* CALLBACK_RETURN_URL_HELPER */',
    replacement: await readFile('static/auth/callback.js', 'utf8'),
  })
  await Replace.replace({
    path: `packages/build/.tmp/server/static-server/static/index.html`,
    occurrence: '/packages/renderer-worker/node_modules/@lvce-editor/renderer-process/dist/rendererProcessMain.js',
    replacement: `/${commitHash}/packages/renderer-process/dist/rendererProcessMain.js`,
  })
  await Replace.replace({
    path: `packages/build/.tmp/server/static-server/static/index.html`,
    occurrence: '/icons',
    replacement: `/${commitHash}/icons`,
  })
  await Replace.replace({
    path: `packages/build/.tmp/server/static-server/static/index.html`,
    occurrence: '/manifest.json',
    replacement: `/${commitHash}/manifest.json`,
  })
  await Replace.replace({
    path: `packages/build/.tmp/server/static-server/static/index.html`,
    occurrence: '/css',
    replacement: `/${commitHash}/css`,
  })
  await AddRuntimeConfigToIndexHtml.addRuntimeConfigToIndexHtml({
    path: `packages/build/.tmp/server/static-server/static/index.html`,
    platform: 'remote',
    assetDir: `/${commitHash}`,
  })
  for (const route of applicationPageRoutes) {
    const dir = `packages/build/.tmp/server/static-server/static/${route}`
    const path = `${dir}/index.html`
    await Mkdir.mkdir(dir)
    await Copy.copyFile({
      from: 'packages/build/.tmp/server/static-server/static/index.html',
      to: path,
    })
    await AddRuntimeConfigToIndexHtml.addRuntimeConfigToIndexHtml({
      path,
      platform: 'remote',
      assetDir: `/${commitHash}`,
      preloadWorkers: applicationPagePreloadWorkers,
    })
  }
  await BundleCss.bundleCss({
    outDir: `packages/build/.tmp/server/static-server/static/${commitHash}/css`,
    assetDir: `/${commitHash}`,
  })
  await copyIcons(`packages/build/.tmp/server/static-server/static/${commitHash}/icons`)
  await Copy.copy({
    from: 'packages/shared-process/node_modules/@lvce-editor/preview-process/files/previewInjectedCode.js',
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/js/preview-injected.js`,
  })
  await Copy.copyFile({
    from: 'packages/shared-process/node_modules/@lvce-editor/preload/src/index.js',
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/packages/preload/dist/index.js`,
  })
  await Remove.remove(`packages/build/.tmp/server/static-server/static/images`)
  await Remove.remove(`packages/build/.tmp/server/static-server/static/${commitHash}/sounds`)
  await Remove.remove(`packages/build/.tmp/server/static-server/static/${commitHash}/lib-css/modern-normalize.css`)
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

const getObjectDependencies = (obj) => {
  if (!obj || !obj.dependencies) {
    return [] as any[]
  }
  return [obj, ...Object.values(obj.dependencies).flatMap(getObjectDependencies)]
}

const copyStaticServerFiles = async ({ commitHash, product, version, date }) => {
  const etag = `W/"${commitHash}"`
  await Copy.copy({
    from: 'packages/static-server',
    to: 'packages/build/.tmp/server/static-server',
    ignore: ['tsconfig.json', 'package-lock.json', 'node_modules', 'tsconfig.tsbuildinfo', 'test'],
  })
  await Copy.copyFile({
    from: 'LICENSE',
    to: 'packages/build/.tmp/server/static-server/LICENSE',
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/src/parts/IsImmutable/IsImmutable.ts',
    occurrence: 'isImmutable = false',
    replacement: 'isImmutable = true',
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/src/parts/Root/Root.ts',
    occurrence: `export const root = resolve(__dirname, '../../../../../')`,
    replacement: `export const root = resolve(__dirname, '../../../')`,
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/src/parts/ContentSecurityPolicyUpdateWorker/ContentSecurityPolicyUpdateWorker.ts',
    occurrence: `export const value = GetContentSecurityPolicy.getContentSecurityPolicy([
  \`default-src 'none'\`,
  \`connect-src https://github.com https://api.github.com https://release-assets.githubusercontent.com\`,
])
`,
    replacement: `export const value = GetContentSecurityPolicy.getContentSecurityPolicy([
  \`default-src 'none'\`,
])
`,
  })
  await GetStaticFiles.getStaticFiles({
    etag,
    name: product.applicationName,
    productName: product.nameLong,
    version,
    commitHash,
    date,
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/src/parts/GetResponseInfo/GetResponseInfo.ts',
    occurrence: `import * as GetAbsolutePath from '../GetAbsolutePath/GetAbsolutePath.ts'
import * as GetHeaders from '../GetHeaders/GetHeaders.ts'
import * as GetPathEtag from '../GetPathEtag/GetPathEtag.ts'
import * as HttpStatusCode from '../HttpStatusCode/HttpStatusCode.ts'
import { isSupportedMethod } from '../IsSupportedMethod/IsSupportedMethod.ts'
import * as MatchesEtag from '../MatchesEtag/MatchesEtag.ts'
import * as NotFoundResponse from '../NotFoundResponse/NotFoundResponse.ts'
import * as NotModifiedResponse from '../NotModifiedResponse/NotModifiedResponse.ts'
import type { Request } from '../Request/Request.ts'

interface GetResponseInfoOptions {
  readonly applicationName?: string
  readonly isImmutable: boolean
  readonly request: Request
}

export const getResponseInfo = async ({ request, isImmutable, applicationName = 'lvce-oss' }: GetResponseInfoOptions) => {
  if (!isSupportedMethod(request.method)) {
    return {
      absolutePath: '',
      status: HttpStatusCode.MethodNotAllowed,
      headers: {},
    }
  }
  const pathname = request.path || request.url?.split('?')[0] || '/'
  const absolutePath = GetAbsolutePath.getAbsolutePath(pathname)
  const etag = await GetPathEtag.getPathEtag(absolutePath)
  if (!etag) {
    return NotFoundResponse.notFoundResponse
  }
  if (!absolutePath.endsWith('index.html') && MatchesEtag.matchesEtag(request, etag)) {
    return NotModifiedResponse.notModifiedResponse
  }
  const headers = GetHeaders.getHeaders({ absolutePath, etag, isImmutable, isForElectronProduction: false, applicationName })
  return {
    absolutePath,
    status: HttpStatusCode.Ok,
    headers,
  }
}
`,
    replacement: `import * as GetAbsolutePath from '../GetAbsolutePath/GetAbsolutePath.ts'
import * as Headers from '../Headers/Headers.ts'
import * as Files from '../Files/Files.ts'
import * as HttpHeader from '../HttpHeader/HttpHeader.ts'
import * as HttpStatusCode from '../HttpStatusCode/HttpStatusCode.ts'
import * as MatchesEtag from '../MatchesEtag/MatchesEtag.ts'
import * as NotFoundResponse from '../NotFoundResponse/NotFoundResponse.ts'
import { isSupportedMethod } from '../IsSupportedMethod/IsSupportedMethod.ts'


export const getResponseInfo = async ({ request, isImmutable, applicationName = 'lvce-oss' }) => {
  if (!isSupportedMethod(request.method)) {
    return {
      absolutePath: '',
      status: HttpStatusCode.MethodNotAllowed,
      headers: {},
    }
  }
  const pathname = request.path || request.url?.split('?')[0] || '/'
  if(!Object.hasOwn(Files.files, pathname)){
    return NotFoundResponse.notFoundResponse
  }
  const index = Files.files[pathname]
  const headers = Headers.headers[index]
  const etag = headers[HttpHeader.Etag] || Files.etag
  const absolutePath = GetAbsolutePath.getAbsolutePath(pathname)
  if (etag && MatchesEtag.matchesEtag(request, etag)) {
    return {
      absolutePath: '',
      status: HttpStatusCode.NotModifed,
      headers: {
        [HttpHeader.Etag]: etag,
      },
    }
  }
  return {
    absolutePath,
    status: HttpStatusCode.Ok,
    headers,
  }
}
`,
  })
  // await Replace.replace({
  //   path: 'packages/build/.tmp/server/static-server/src/parts/Headers/Headers.ts',
  //   occurrence: `frame-ancestors 'none'`,
  //   replacement: `\${frameAncestors}`,
  // })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/src/parts/GetAbsolutePath/GetAbsolutePath.ts',
    occurrence: `  if (pathName.startsWith('/packages')) {
    return getContainedPath(root, pathName)
  }
`,
    replacement: '',
  })
  // await Replace.replace({
  //   path: 'packages/build/.tmp/server/static-server/src/parts/Headers/Headers.ts',
  //   occurrence: `frame-src 'self' http://localhost:3001 http://localhost:3002`,
  //   replacement: `\${frameSrc}`,
  // })
  // await Replace.replace({
  //   path: 'packages/build/.tmp/server/static-server/src/parts/Headers/Headers.ts',
  //   occurrence: `"default-src 'none'; font-src 'self'; img-src 'self'`,
  //   replacement: `\`default-src 'none'; font-src 'self'; img-src 'self'`,
  // })
  //   await Replace.replace({
  //     path: 'packages/build/.tmp/server/static-server/src/parts/Headers/Headers.ts',
  //     occurrence: `manifest-src 'self';"`,
  //     replacement: `manifest-src 'self';\``,
  //   })
  //   await Replace.replace({
  //     path: 'packages/build/.tmp/server/static-server/src/parts/Headers/Headers.ts',
  //     occurrence: `export const headers =`,
  //     replacement: `import * as GetGitpodPreviewUrl from '../GetGitpodPreviewUrl/GetGitpodPreviewUrl.js'
  // import * as IsGitpod from '../IsGitpod/IsGitpod.js'

  // const frameSrc = IsGitpod.isGitpod ? \`frame-src 'self' \${GetGitpodPreviewUrl.getGitpodPreviewUrl(3001)} \${GetGitpodPreviewUrl.getGitpodPreviewUrl(3002)}\` : \`frame-src 'self' http://localhost:3001 http://localhost:3002\`

  // const frameAncestors = IsGitpod.isGitpod ? 'frame-ancestors *.gitpod.io': \`frame-ancestors 'none'\`

  // export const headers =`,
  //   })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/src/parts/IpcChildModule/IpcChildModule.ts',
    occurrence: `  switch (method) {
    case IpcChildType.NodeForkedProcess:
      return NodeForkedProcessRpcClient.create
    case IpcChildType.NodeWorker:
      return NodeWorkerRpcClient.create
    case IpcChildType.ElectronUtilityProcess:
      return ElectronUtilityProcessRpcClient.create
    case IpcChildType.ElectronMessagePort:
      return ElectronMessagePortRpcClient.create
    case IpcChildType.WebSocket:
      return NodeWebSocketRpcClient.create
    default:
      throw new Error('unexpected ipc type')
  }`,
    replacement: `  switch (method) {
    case IpcChildType.NodeForkedProcess:
      return NodeForkedProcessRpcClient.create
    case IpcChildType.NodeWorker:
      return NodeWorkerRpcClient.create
    default:
      throw new Error('unexpected ipc type')
  }`,
  })
}

const bundleStaticServer = async ({ commitHash }) => {
  await BundleJs.bundleJs({
    cwd: Path.absolute('packages/build/.tmp/server/static-server'),
    from: `./src/static-server.ts`,
    platform: 'node',
    sourceMap: false,
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/dist/static-server.js',
    occurrence: `const root = resolve$1(__dirname$1, '../../../')`,
    replacement: `const root = resolve$1(__dirname$1, '..')`,
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/package.json',
    occurrence: `"main": "src/static-server.ts"`,
    replacement: `"main": "dist/static-server.js"`,
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/dist/static-server.js',
    occurrence: `\nconst files = {};\n`,
    replacement: ``,
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/dist/static-server.js',
    occurrence: `\nconst headers = [];\n`,
    replacement: ``,
  })
  await Replace.replace({
    path: 'packages/build/.tmp/server/static-server/dist/static-server.js',
    occurrence: `import { readFile } from 'node:fs/promises';`,
    replacement: `import { readFile } from 'node:fs/promises';
import config from '../config.json' with { type: 'json' };

const { files, headers } = config;`,
  })
  const old = await JsonFile.readJson('packages/build/.tmp/server/static-server/package.json')
  const { dependencies, ...rest } = old
  await JsonFile.writeJson({
    to: 'packages/build/.tmp/server/static-server/package.json',
    value: rest,
  })
  await Remove.remove('packages/build/.tmp/server/static-server/src')
  await Remove.remove('packages/build/.tmp/server/static-server/node_modules')
}

const bundleRendererWorkerAndRendererProcessJs = async ({ commitHash, version, date, product, iconThemeEtag }) => {
  const assetDir = `/${commitHash}`
  const platform = 'remote'
  const toRoot = `packages/build/.tmp/server/static-server/static/${commitHash}`
  await BundleWorkers.bundleWorkers({
    platform,
    assetDir,
    commitHash,
    version,
    date,
    product,
    toRoot,
    iconThemeEtag,
  })
}

const generatePlaygroundFileMap = async ({ commitHash }) => {
  const staticBasePath = Path.absolute(`packages/build/.tmp/server/static-server/static/${commitHash}`)
  const fileSet = new Set()

  // Add playground files
  const playgroundPath = Path.absolute(`packages/build/.tmp/server/static-server/static/${commitHash}/playground`)
  try {
    const playgroundDirents = await readdir(playgroundPath, { recursive: true, withFileTypes: true })
    const playgroundFiles = playgroundDirents
      .filter((dirent) => dirent.isFile())
      .map((file) => {
        const relativePath = file.parentPath.replace(playgroundPath, '')
        return `/playground${relativePath}/${file.name}`
      })
    playgroundFiles.forEach((file) => fileSet.add(file))
  } catch (error) {
    // Playground directory might not exist yet
  }

  // Add source files from playground (all git-tracked source files)
  const sourceBasePath = Path.absolute(`packages/build/.tmp/server/static-server/static/${commitHash}/playground`)
  try {
    const sourceDirents = await readdir(sourceBasePath, { recursive: true, withFileTypes: true })
    const sourceFiles = sourceDirents
      .filter((dirent) => dirent.isFile())
      .map((file) => {
        const relativePath = file.parentPath.replace(sourceBasePath, '')
        return `/playground${relativePath}/${file.name}`
      })
    sourceFiles.forEach((file) => fileSet.add(file))
  } catch (error) {
    // Source directory might not exist yet
  }

  // Add extension files (if any are served)
  const extensionsPath = Path.absolute(`packages/build/.tmp/server/static-server/static/${commitHash}/extensions`)
  try {
    const extensionsDirents = await readdir(extensionsPath, { recursive: true, withFileTypes: true })
    const extensionFiles = extensionsDirents
      .filter((dirent) => dirent.isFile())
      .map((file) => {
        const relativePath = file.parentPath.replace(staticBasePath, '')
        return `${relativePath}/${file.name}`
      })
    extensionFiles.forEach((file) => fileSet.add(file))
  } catch (error) {
    // Extensions directory might not exist yet
  }

  // Add packages files (source files that are served)
  const packagesPath = Path.absolute(`packages/build/.tmp/server/static-server/static/${commitHash}/packages`)
  try {
    const packagesDirents = await readdir(packagesPath, { recursive: true, withFileTypes: true })
    const packageFiles = packagesDirents
      .filter((dirent) => dirent.isFile())
      .map((file) => {
        const relativePath = file.parentPath.replace(staticBasePath, '')
        return `${relativePath}/${file.name}`
      })
    packageFiles.forEach((file) => fileSet.add(file))
  } catch (error) {
    // Packages directory might not exist yet
  }

  const files = Array.from(fileSet).sort()
  const fileMapPath = Path.absolute(`packages/build/.tmp/server/static-server/static/${commitHash}/config/fileMap.json`)
  await JsonFile.writeJson({
    to: fileMapPath,
    value: files,
  })
}

const copyPlaygroundFiles = async ({ commitHash }) => {
  // For server builds, only copy languages and sample-folder to keep it lightweight
  // (Source files are only included in static builds)
  await Copy.copy({
    from: `packages/build/files/playground-source/languages`,
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/playground/languages`,
  })
  await Copy.copy({
    from: `packages/build/files/playground-source/sample-folder`,
    to: `packages/build/.tmp/server/static-server/static/${commitHash}/playground/sample-folder`,
  })
  await generatePlaygroundFileMap({ commitHash })
}

export const shouldBeCopied = (extensionName) => {
  return (
    extensionName === 'builtin.codex' ||
    extensionName === 'builtin.claude' ||
    extensionName === 'builtin.media-preview' ||
    extensionName === 'builtin.video-preview' ||
    extensionName === 'builtin.vscode-icons' ||
    extensionName === 'builtin.language-features-json' ||
    extensionName === 'builtin.version-lens' ||
    extensionName.startsWith('builtin.theme-') ||
    extensionName.startsWith('builtin.language-basics-')
  )
}

const copyExtensions = async ({ commitHash }) => {
  const extensionNames = await readdir(Path.absolute('extensions'))
  for (const extensionName of extensionNames) {
    if (shouldBeCopied(extensionName)) {
      await Copy.copy({
        from: `extensions/${extensionName}`,
        to: `packages/build/.tmp/server/static-server/static/${commitHash}/extensions/${extensionName}`,
      })
    }
  }
  await RemoveSourceMaps.removeSourceMappingUrls(`packages/build/.tmp/server/static-server/static/${commitHash}/extensions`)
  // await Copy.copy({
  //   from: `packages/build/.tmp/server/static-server/static/${commitHash}/extensions/builtin.vscode-icons/icons`,
  //   to: `packages/build/.tmp/server/static-server/static/${commitHash}/file-icons`,
  // })
  // await Remove.remove(`packages/build/.tmp/server/static-server/static/${commitHash}/extensions/builtin.vscode-icons/icons`)
  // await Replace.replace({
  //   path: `packages/build/.tmp/server/static-server/static/${commitHash}/extensions/builtin.vscode-icons/icon-theme.json`,
  //   occurrence: '/icons',
  //   replacement: '/file-icons',
  // })
}

const writeBundledDependenciesSbom = async ({ version }) => {
  const workers = await JsonFile.readJson(BundleWorkers.workersJsonPath)
  await BundledDependenciesSbom.writeStaticServerSbom({
    to: `packages/build/.tmp/server/static-server/${BundledDependenciesSbom.staticServerSbomFileName}`,
    version,
    workers,
    getWorkerSourcePath: (worker) => BundleWorkers.getWorkerSourcePath(worker.defaultPath),
  })
}

export const buildStaticServer = async ({ product, commitHash, version, date }) => {
  const iconThemeEtag = await GetIconThemeEtag.getIconThemeEtag()
  console.time('bundleRendererWorkerAndRendererProcessJs')
  await bundleRendererWorkerAndRendererProcessJs({ commitHash, version, date, product, iconThemeEtag })
  console.timeEnd('bundleRendererWorkerAndRendererProcessJs')

  console.time('copyExtensions')
  await copyExtensions({ commitHash })
  console.timeEnd('copyExtensions')

  console.time('copyPlaygroundFiles')
  await copyPlaygroundFiles({ commitHash })
  console.timeEnd('copyPlaygroundFiles')

  console.time('copyStaticFiles')
  await copyStaticFiles({ commitHash })
  console.timeEnd('copyStaticFiles')

  console.time('copyStaticServerFiles')
  await copyStaticServerFiles({ commitHash, product, version, date })
  console.timeEnd('copyStaticServerFiles')

  console.time('bundleStaticServer')
  await bundleStaticServer({ commitHash })
  console.timeEnd('bundleStaticServer')

  console.time('writeBundledDependenciesSbom')
  await writeBundledDependenciesSbom({ version })
  console.timeEnd('writeBundledDependenciesSbom')
}
