import { VError } from '@lvce-editor/verror'
import * as Exec from '../Exec/Exec.ts'

export const getCommitHash = async () => {
  try {
    // Static exports and asset paths expect exactly 7 characters. `--short=7` lengthens the abbreviation
    // when another object shares the prefix, so cut the full hash instead.
    const { stdout } = await Exec.exec('git', ['rev-parse', 'HEAD'])
    return stdout.trim().slice(0, 7)
  } catch (error) {
    throw new VError(error, 'Failed to get commit hash')
  }
}

export const getCommitMessage = async () => {
  try {
    const { stdout } = await Exec.exec('git', ['log', '-1', '--pretty=%B'])
    return stdout.trim()
  } catch (error) {
    throw new VError(error, 'Failed to get commit message')
  }
}
