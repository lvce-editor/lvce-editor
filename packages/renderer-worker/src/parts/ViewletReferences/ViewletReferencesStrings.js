import * as I18NString from '../I18NString/I18NString.js'

/**
 * @enum {string}
 */
const UiStrings = {
  Refresh: 'Refresh',
  Clear: 'Clear',
  CollapseAll: 'Collapse All',
  Open: 'Open',
  Expand: 'Expand',
  Collapse: 'Collapse',
}

export const refresh = () => {
  return I18NString.i18nString(UiStrings.Refresh)
}

export const clear = () => {
  return I18NString.i18nString(UiStrings.Clear)
}

export const collapseAll = () => {
  return I18NString.i18nString(UiStrings.CollapseAll)
}

export const open = () => {
  return I18NString.i18nString(UiStrings.Open)
}

export const expand = () => {
  return I18NString.i18nString(UiStrings.Expand)
}

export const collapse = () => {
  return I18NString.i18nString(UiStrings.Collapse)
}
