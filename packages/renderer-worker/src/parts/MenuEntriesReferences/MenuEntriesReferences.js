import * as LocationType from '../LocationType/LocationType.js'
import * as MenuEntryId from '../MenuEntryId/MenuEntryId.js'
import * as MenuItemFlags from '../MenuItemFlags/MenuItemFlags.js'
import * as ReferencesWorker from '../ReferencesWorker/ReferencesWorker.js'
import * as ViewletReferencesStrings from '../ViewletReferences/ViewletReferencesStrings.js'

export const id = MenuEntryId.References

const getRowEntries = (uid, index, row) => {
  if (row.type === LocationType.Leaf) {
    return [
      {
        id: 'referencesOpen',
        label: ViewletReferencesStrings.open(),
        flags: MenuItemFlags.None,
        command: 'Viewlet.executeViewletCommand',
        args: [uid, 'handleClickReference', index],
      },
    ]
  }
  // file rows toggle through the same command as a click
  const label = row.type === LocationType.Collapsed ? ViewletReferencesStrings.expand() : ViewletReferencesStrings.collapse()
  return [
    {
      id: 'referencesToggleFile',
      label,
      flags: MenuItemFlags.None,
      command: 'Viewlet.executeViewletCommand',
      args: [uid, 'handleClickReference', index],
    },
  ]
}

// dataIndex is the data-index of the right clicked element; it is missing when the click was on empty space
export const getMenuEntries = async (uid, dataIndex) => {
  const index = Number.parseInt(dataIndex, 10)
  const row = Number.isNaN(index) ? undefined : await ReferencesWorker.invoke('References.getDisplayReference', uid, index)
  const rowEntries = row ? getRowEntries(uid, index, row) : []
  return [
    ...rowEntries,
    {
      id: 'referencesCollapseAll',
      label: ViewletReferencesStrings.collapseAll(),
      flags: MenuItemFlags.None,
      command: 'Viewlet.executeViewletCommand',
      args: [uid, 'handleClickAction', 'collapseAll'],
    },
    {
      id: 'referencesClear',
      label: ViewletReferencesStrings.clear(),
      flags: MenuItemFlags.None,
      command: 'Viewlet.executeViewletCommand',
      args: [uid, 'handleClickAction', 'clear'],
    },
  ]
}
