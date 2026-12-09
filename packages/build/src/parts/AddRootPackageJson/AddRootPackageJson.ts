import * as JsonFile from '../JsonFile/JsonFile.ts'

export const addRootPackageJson = async ({
  cachePath,
  electronVersion,
  product,
  bundleMainProcess,
  version,
  mainPath = '',
}: {
  cachePath: string
  electronVersion: string
  product: any
  bundleMainProcess: boolean
  version: string
  mainPath?: string
}) => {
  const main = mainPath || (bundleMainProcess ? 'packages/main-process/dist/mainProcessMain.js' : 'packages/main-process/src/mainProcessMain.js')
  const type = 'module'
  await JsonFile.writeJson({
    to: `${cachePath}/package.json`,
    value: {
      name: product.applicationName,
      productName: product.nameLong,
      desktopName: `${product.applicationName}.desktop`,
      version: version,
      electronVersion,
      type,
      main,
    },
  })
}
