/** @typedef {'ide' | 'chat' | 'board'} ElectronLayout */

/** @type {readonly ElectronLayout[]} */
export const electronLayouts = ['ide', 'chat', 'board']

const chatDeferredWorkers = ['editorWorker', 'syntaxHighlightingWorker', 'statusBarWorker']

/** @type {Record<ElectronLayout, readonly string[]>} */
const deferredWorkers = {
  ide: [],
  chat: chatDeferredWorkers,
  board: [...chatDeferredWorkers, 'mainAreaWorker'],
}

const chatPathPattern = /(?:^|\/)chat(?:\/|\.html)?$/
const boardPathPattern = /(?:^|\/)(?:board(?:\.html)?|boards)\/?$/
const configElementPattern = /(<script id="Config" type="application\/json">)([\s\S]*?)(<\/script>)/
const whitespaceOnlyPattern = /^\s*$/

/**
 * @param {unknown} layout
 * @returns {layout is ElectronLayout}
 */
const isElectronLayout = (layout) => layout === 'ide' || layout === 'chat' || layout === 'board'

/**
 * Selects the Electron page for a URL so that each page can ship its own worker preloads.
 * @param {string} url an absolute URL or a path including its query
 * @returns {ElectronLayout}
 */
export const getElectronLayout = (url) => {
  const { pathname, searchParams } = new URL(url, 'http://localhost')
  if (searchParams.has('cpuProfile') || searchParams.has('editorTransfer') || searchParams.has('openUri')) {
    return 'ide'
  }
  const requested = searchParams.get('layout')
  if (isElectronLayout(requested)) {
    return requested
  }
  if (chatPathPattern.test(pathname)) {
    return 'chat'
  }
  if (boardPathPattern.test(pathname)) {
    return 'board'
  }
  return 'ide'
}

/** @param {ElectronLayout} layout */
export const getElectronLayoutPage = (layout) => (layout === 'ide' ? 'index.html' : `${layout}.html`)

/**
 * @param {ElectronLayout} layout
 * @param {readonly string[]} preloadWorkers
 */
export const getElectronLayoutPreloadWorkers = (layout, preloadWorkers) =>
  preloadWorkers.filter((worker) => !deferredWorkers[layout].includes(worker))

/**
 * @param {string} content
 * @param {number} index
 */
const getHtmlIndentation = (content, index) => {
  const lineStart = content.lastIndexOf('\n', index - 1) + 1
  const indentation = content.slice(lineStart, index)
  return whitespaceOnlyPattern.test(indentation) ? indentation : ''
}

/**
 * @param {object} config
 * @param {string} indentation
 */
const serializeConfig = (config, indentation) => {
  const json = JSON.stringify(config, null, 2).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026')
  const contentIndentation = `${indentation}  `
  return `${contentIndentation}${json.replaceAll('\n', `\n${contentIndentation}`)}`
}

/**
 * Removes the workers that a layout loads on demand from the page's preload configuration.
 * @param {string} html
 * @param {ElectronLayout} layout
 */
export const getElectronLayoutHtml = (html, layout) => {
  if (layout === 'ide') {
    return html
  }
  const match = configElementPattern.exec(html)
  if (!match) {
    return html
  }
  const config = JSON.parse(match[2])
  if (!Array.isArray(config.preloadWorkers)) {
    return html
  }
  const newConfig = { ...config, preloadWorkers: getElectronLayoutPreloadWorkers(layout, config.preloadWorkers) }
  const indentation = getHtmlIndentation(html, match.index)
  const element = `${match[1]}\n${serializeConfig(newConfig, indentation)}\n${indentation}${match[3]}`
  return html.slice(0, match.index) + element + html.slice(match.index + match[0].length)
}
