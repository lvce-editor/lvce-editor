import * as I18nString from '../I18NString/I18NString.js'

const UiStrings = {
  ExtensionDisabled: '{PH1} extension has been disabled',
  ReopenWithTextEditor: 'Reopen with Text Editor',
  UnknownExtensionDisabled: 'Extension contributing this view has been disabled',
  ViewNotRestored: 'This view could not be restored after the workspace changed: {PH1}',
  ViewUnavailable: 'This view is unavailable. Its extension may have been disabled or uninstalled.',
}

export const extensionDisabled = (extensionName: string): string => {
  return extensionName
    ? I18nString.i18nString(UiStrings.ExtensionDisabled, { PH1: extensionName })
    : I18nString.i18nString(UiStrings.UnknownExtensionDisabled)
}

export const reopenWithTextEditor = (): string => {
  return I18nString.i18nString(UiStrings.ReopenWithTextEditor)
}

export const viewNotRestored = (errorMessage: string): string => {
  return I18nString.i18nString(UiStrings.ViewNotRestored, { PH1: errorMessage })
}

export const viewUnavailable = (): string => {
  return I18nString.i18nString(UiStrings.ViewUnavailable)
}
