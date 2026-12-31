export const state = {
  loadState: false,
  isHydrating: false,
  fileNameMap: Object.create(null),
  extensionMap: Object.create(null),
  tokenizerMap: Object.create(null),
  explicitLanguageMap: Object.create(null),
  /**
   * @type {any[]}
   */
  firstLines: [],
  /**
   * @type {string[]}
   */
  hasWarned: [],
  /**
   * All registered languages in registration order, later ones take precedence.
   *
   * @type {any[]}
   */
  registeredLanguages: [],
}

export const getFirstLines = () => {
  return state.firstLines
}

export const hasLanguageByExtension = (extension) => {
  return extension in state.extensionMap
}

export const getLanguageByExtension = (extension) => {
  return state.extensionMap[extension]
}

export const hasLanguageByFileName = (fileName) => {
  return fileName in state.fileNameMap
}

export const getLanguageByFileName = (fileName) => {
  return state.fileNameMap[fileName]
}

export const getTokenizeFunctionPath = (languageId) => {
  // TODO what if language.tokenize is not of type string? -> handle error gracefully
  return state.tokenizerMap[languageId] || ''
}

export const getExplicitLanguageId = (uri) => {
  return state.explicitLanguageMap[uri]
}

export const setExplicitLanguageId = (uri, languageId) => {
  state.explicitLanguageMap[uri] = languageId
}

export const clearExplicitLanguageId = (uri) => {
  delete state.explicitLanguageMap[uri]
}

export const setHydrating = (value) => {
  state.isHydrating = value
}

export const setLoaded = (value) => {
  state.loaded = true
}

export const addExtension = (extension, languageId) => {
  state.extensionMap[extension] = languageId
}

export const addFirstLine = (regex, languageId) => {
  state.firstLines.push({ regex, languageId })
}

export const hasWarned = (languageId) => {
  return state.hasWarned.includes(languageId)
}

export const addWarned = (languageId) => {
  return state.hasWarned.push(languageId)
}

export const addFileName = (fileName, languageId) => {
  state.fileNameMap[fileName] = languageId
}

export const addTokenizer = (languageId, tokenizer) => {
  state.tokenizerMap[languageId] = tokenizer
}

export const addRegisteredLanguage = (language) => {
  state.registeredLanguages.push(language)
}

export const removeRegisteredLanguages = (languages) => {
  state.registeredLanguages = state.registeredLanguages.filter((language) => !languages.includes(language))
  return state.registeredLanguages
}

export const clearContributions = () => {
  state.fileNameMap = Object.create(null)
  state.extensionMap = Object.create(null)
  state.tokenizerMap = Object.create(null)
  state.firstLines = []
}

export const hasLoaded = () => {
  return state.loaded
}
