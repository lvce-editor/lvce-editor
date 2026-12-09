import * as GetFilteredCssDeclarations from '../GetFilteredCssDeclarations/GetFilteredCssDeclarations.ts'

// A worker can host several viewlets, e.g. `viewlet` and `sideBarViewlet` for the panel worker.
const isViewletKey = (key) => {
  return key === 'viewlet' || key.endsWith('Viewlet')
}

export const filterWorkerViewletCss = (workers) => {
  return workers.map((worker) => {
    let filteredWorker = worker
    for (const [key, viewlet] of Object.entries(worker)) {
      if (!isViewletKey(key) || !Array.isArray((viewlet as any)?.css)) {
        continue
      }
      filteredWorker = {
        ...filteredWorker,
        [key]: {
          ...(viewlet as any),
          css: GetFilteredCssDeclarations.getFilteredCssDeclarations((viewlet as any).css),
        },
      }
    }
    return filteredWorker
  })
}
