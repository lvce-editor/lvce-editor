const configElement = document.getElementById('Config')
const config = JSON.parse(configElement.textContent)
const { pathname, searchParams } = new URL(location.href)

const getSavedLayout = () => {
  try {
    return JSON.parse(localStorage.getItem('Layout'))
  } catch {
    return undefined
  }
}

const getLayout = () => {
  if (searchParams.has('cpuProfile') || searchParams.has('editorTransfer') || searchParams.has('openUri')) {
    return 'ide'
  }
  const requested = searchParams.get('layout')
  if (requested === 'ide' || requested === 'chat' || requested === 'board') {
    return requested
  }
  if (/(?:^|\/)chat(?:\/|\.html)?$/.test(pathname)) {
    return 'chat'
  }
  if (/(?:^|\/)(?:board(?:\.html)?|boards)\/?$/.test(pathname)) {
    return 'board'
  }
  const saved = getSavedLayout()
  if (saved?.aiNativeLayout !== true) {
    return 'ide'
  }
  return saved.sideBarView === 'chat2.views.board' ? 'board' : 'chat'
}

const layout = getLayout()
if (layout !== 'ide' && Array.isArray(config.preloadWorkers)) {
  const deferred = ['editorWorker', 'syntaxHighlightingWorker', 'statusBarWorker']
  if (layout === 'board') {
    deferred.push('mainAreaWorker')
  }
  config.preloadWorkers = config.preloadWorkers.filter((worker) => !deferred.includes(worker))
  configElement.textContent = JSON.stringify(config)
}
