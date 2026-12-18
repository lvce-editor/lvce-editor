import { readdir } from 'node:fs/promises'
import * as Path from '../Path/Path.ts'
import * as Template from '../Template/Template.ts'

const debianMaintainerScripts = ['preinst', 'postinst', 'prerm', 'postrm']

const RE_COMMIT_HASH = /^[\da-f]{7}$/

export const getStaticCommitHash = async (staticPath: string): Promise<string> => {
  const dirents = await readdir(Path.absolute(staticPath), { withFileTypes: true })
  const commitHashes = dirents.filter((dirent) => dirent.isDirectory() && RE_COMMIT_HASH.test(dirent.name)).map((dirent) => dirent.name)
  if (commitHashes.length !== 1) {
    throw new Error(`Expected exactly one commit hash directory in ${staticPath}, found ${commitHashes.length}`)
  }
  return commitHashes[0]
}

export const writeDebianMaintainerScripts = async ({
  applicationName,
  commitHash,
  controlPath,
}: {
  applicationName: string
  commitHash: string
  controlPath: string
}): Promise<void> => {
  for (const script of debianMaintainerScripts) {
    await Template.write(
      `debian_${script}`,
      `${controlPath}/${script}`,
      {
        '@@NAME@@': applicationName,
        '@@COMMIT_HASH@@': commitHash,
      },
      755,
    )
  }
}
