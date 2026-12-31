// The panel worker creates the views of side bars, also when the layout is restored at startup.
// The layout remembers which view it restores in which side bar, so that this view can be told
// apart from a view that the user opens while the side bar still loads.
const restoredViews = new Map<number, string>()

export const add = (sideBarUid: number, viewId: string): void => {
  restoredViews.set(sideBarUid, viewId)
}

/**
Only the first view that is created in a restored side bar can be the restored one.
*/
export const take = (sideBarUid: number, viewId: string): boolean => {
  const restoredViewId = restoredViews.get(sideBarUid)
  restoredViews.delete(sideBarUid)
  return restoredViewId === viewId
}
