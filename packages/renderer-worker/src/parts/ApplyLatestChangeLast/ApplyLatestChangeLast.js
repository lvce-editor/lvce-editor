/**
 * Changes can overlap, and an older one can finish after a newer one and replace its result. The latest
 * change is then applied again. Waiting for the older one instead could block on an unreachable remote.
 * @param {(...args: readonly any[]) => Promise<boolean>} applyChange resolves to whether a result was applied
 */
export const applyLatestChangeLast = (applyChange) => {
  let latestId = 0
  let latestFinishedId = 0
  let latestArgs = /** @type {readonly any[]} */ ([])

  const handleChange = async (...args) => {
    const id = ++latestId
    latestArgs = args
    let applied = false
    try {
      applied = await applyChange(...args)
    } finally {
      latestFinishedId = Math.max(latestFinishedId, id)
    }
    // When the latest change is still in progress, it finishes after this one and needs no repetition.
    if (applied && id < latestFinishedId && latestFinishedId === latestId) {
      await handleChange(...latestArgs)
    }
  }

  return handleChange
}
