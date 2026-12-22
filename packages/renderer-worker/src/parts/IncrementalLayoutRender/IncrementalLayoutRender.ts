import { diffTree } from '../DiffTree/DiffTree.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as VirtualDomElements from '../VirtualDomElements/VirtualDomElements.js'

type Command = readonly any[]
type Dom = readonly any[]

interface RenderedDom {
  readonly dom: Dom
  /**
   * Views that were appended to the layout element without being part of its dom.
   */
  readonly appendedUids: Set<number>
  readonly references: ReadonlyMap<number, string> | undefined
}

/**
 * The dom that renderer process currently shows for each layout. It is recorded where commands
 * are sent, in the order they are sent, because the state in renderer worker can be ahead of the
 * screen. When it is unknown what is shown, there is no entry and the next render is a full one.
 */
const renderedDoms = new Map<number, RenderedDom>()
const layoutUids = new Set<number>()
const createdUids = new Set<number>()

/**
 * Returns the position of each referenced view, or undefined when a view is referenced twice.
 */
const getReferences = (dom: Dom): ReadonlyMap<number, string> | undefined => {
  const references = new Map<number, string>()
  let isUnique = true
  let index = 0
  const visit = (path: string): void => {
    const node = dom[index++]
    if (!node) {
      return
    }
    if (node.type === VirtualDomElements.Reference) {
      isUnique &&= !references.has(node.uid)
      references.set(node.uid, path)
    }
    const childCount = node.childCount || 0
    for (let i = 0; i < childCount; i++) {
      visit(`${path}/${i}`)
    }
  }
  visit('')
  return isUnique ? references : undefined
}

/**
 * Patches address elements by position. Moving a mounted view changes the position of its old
 * siblings while patching, and a view that doesn't exist yet can't be mounted by a patch.
 */
const canPatch = (oldReferences: ReadonlyMap<number, string>, newReferences: ReadonlyMap<number, string>): boolean => {
  for (const [uid, path] of newReferences) {
    const oldPath = oldReferences.get(uid)
    if (oldPath === undefined ? !createdUids.has(uid) : oldPath !== path) {
      return false
    }
  }
  return true
}

/**
 * Appended views, for example quick pick, come after the children of the layout dom. Positions stay
 * valid as long as the layout element doesn't get more or fewer children of its own.
 */
const canKeepAppended = ({ appendedUids, dom: oldDom }: RenderedDom, newDom: Dom, newReferences: ReadonlyMap<number, string>): boolean => {
  return oldDom[0].childCount === newDom[0].childCount && [...appendedUids].every((uid) => !newReferences.has(uid))
}

const renderLayout = (command: Command): readonly Command[] => {
  const [, uid, dom] = command
  const rendered = renderedDoms.get(uid)
  const references = getReferences(dom)
  renderedDoms.set(uid, { dom, appendedUids: new Set(), references })
  if (!rendered?.references || !references || !canPatch(rendered.references, references)) {
    return [command]
  }
  const hasAppended = rendered.appendedUids.size > 0
  if (hasAppended && !canKeepAppended(rendered, dom, references)) {
    return [command]
  }
  const patches = diffTree(rendered.dom, dom)
  // A full render would remove the appended views
  if (!hasAppended && patches.length > 0 && JSON.stringify(patches).length >= JSON.stringify(dom).length) {
    return [command]
  }
  renderedDoms.set(uid, { dom, appendedUids: rendered.appendedUids, references })
  if (patches.length === 0) {
    return []
  }
  // Viewlet.setPatches would treat a single added node as a new root
  return [['Viewlet.setTreePatches', uid, patches]]
}

const forgetLayoutsReferencing = (uid: number): void => {
  for (const [layoutUid, rendered] of renderedDoms) {
    if (rendered.dom.some((node) => node.type === VirtualDomElements.Reference && node.uid === uid)) {
      renderedDoms.delete(layoutUid)
    }
  }
}

const handleCreate = (id: string, uid: number): void => {
  // An existing element with the same uid is removed from the document
  forgetLayoutsReferencing(uid)
  createdUids.add(uid)
  if (id === ViewletModuleId.Layout) {
    layoutUids.add(uid)
    renderedDoms.delete(uid)
  }
}

const handleDispose = (uid: number): void => {
  forgetLayoutsReferencing(uid)
  createdUids.delete(uid)
  layoutUids.delete(uid)
  renderedDoms.delete(uid)
  for (const rendered of renderedDoms.values()) {
    rendered.appendedUids.delete(uid)
  }
}

const handleAppend = (parentUid: number, uid: number, referenceNodes: readonly number[] | undefined): void => {
  forgetLayoutsReferencing(uid)
  if (referenceNodes) {
    // The view can be inserted between the children of the layout
    renderedDoms.delete(parentUid)
    return
  }
  renderedDoms.get(parentUid)?.appendedUids.add(uid)
}

const trackCommand = (command: Command): void => {
  switch (command[0]) {
    case 'Viewlet.append':
    case 'Viewlet.appendViewlet':
      handleAppend(command[1], command[2], command[3])
      break
    case 'Viewlet.create':
    case 'Viewlet.createFunctionalRoot':
      handleCreate(command[1], command[2] ?? command[1])
      break
    case 'Viewlet.createPlaceholder':
      renderedDoms.delete(command[2])
      break
    case 'Viewlet.dispose':
      handleDispose(command[1])
      break
    case 'Viewlet.appendToBody':
    case 'Viewlet.appendToRoot':
    case 'Viewlet.handleError':
      forgetLayoutsReferencing(command[1])
      break
    case 'Viewlet.move':
    case 'Viewlet.replaceChildren':
    case 'Viewlet.show':
    case 'WebView.appendOnly':
    case 'WebView.load':
      renderedDoms.clear()
      break
    case 'Viewlet.setDom':
    case 'Viewlet.setPatches':
    case 'Viewlet.setTreePatches':
      renderedDoms.delete(command[1])
      break
    default:
      break
  }
}

const isLayoutRender = (command: Command): boolean => {
  return command[0] === 'Viewlet.setDom2' && layoutUids.has(command[1])
}

const isCreate = (command: Command, uid: number): boolean => {
  return (command[0] === 'Viewlet.create' || command[0] === 'Viewlet.createFunctionalRoot') && (command[2] ?? command[1]) === uid
}

/**
 * Disposing a view removes its element, which would shift the elements after it. When the layout
 * drops the view in the same batch, returns the index of that render so the view is disposed after it.
 */
const getDeferredDisposeIndex = (commands: readonly Command[], index: number): number => {
  const uid = commands[index][1]
  for (const [layoutUid, { references }] of renderedDoms) {
    if (!references?.has(uid)) {
      continue
    }
    for (let i = index + 1; i < commands.length; i++) {
      const command = commands[i]
      if (isCreate(command, uid) || (command[0] === 'Viewlet.dispose' && command[1] === layoutUid)) {
        return -1
      }
      if (isLayoutRender(command) && command[1] === layoutUid) {
        return getReferences(command[2])?.has(uid) === false ? i : -1
      }
    }
  }
  return -1
}

/**
 * Replaces full renders of a layout with patches when it is known what is currently shown.
 */
export const applyIncrementalRender = (commands: readonly any[]): readonly any[] => {
  const result: any[] = []
  const deferred = new Map<number, Command[]>()
  for (const [index, command] of commands.entries()) {
    if (!Array.isArray(command)) {
      result.push(command)
      continue
    }
    if (isLayoutRender(command)) {
      result.push(...renderLayout(command))
      for (const disposeCommand of deferred.get(index) || []) {
        trackCommand(disposeCommand)
        result.push(disposeCommand)
      }
      continue
    }
    const deferredIndex = command[0] === 'Viewlet.dispose' ? getDeferredDisposeIndex(commands, index) : -1
    if (deferredIndex !== -1) {
      deferred.set(deferredIndex, [...(deferred.get(deferredIndex) || []), command])
      continue
    }
    trackCommand(command)
    result.push(command)
  }
  return result
}

/**
 * Must be called when it is unknown which commands were applied, for example after an error.
 */
export const forgetRenderedDoms = (): void => {
  renderedDoms.clear()
}

export const reset = (): void => {
  renderedDoms.clear()
  layoutUids.clear()
  createdUids.clear()
}
