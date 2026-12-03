const configScript = /(<script id="Config" type="application\/json">[\s\S]*?<\/script>)/

/** @param {string} html */
export const addElectronStartupWorkerPreloads = (html, assetDir = '') =>
  html.replace(configScript, `$1\n    <script type="module" src="${assetDir}/startupWorkerPreloads.js"></script>`)
