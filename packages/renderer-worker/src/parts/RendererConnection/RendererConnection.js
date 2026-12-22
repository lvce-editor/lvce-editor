// Separate from RendererProcess so that modules which remember what they sent can be told
// to forget it, without RendererProcess depending on them.
const listeners = new Set()

export const onDidReplace = (listener) => {
  listeners.add(listener)
}

export const handleReplaced = () => {
  for (const listener of listeners) {
    listener()
  }
}
