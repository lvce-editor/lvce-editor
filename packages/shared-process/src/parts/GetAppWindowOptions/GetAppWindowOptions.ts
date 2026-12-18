import * as ExtensionManagementColorTheme from '../ExtensionManagement/ExtensionManagementColorTheme.ts'
import * as GetBrowserWindowOptions from '../GetBrowserWindowOptions/GetBrowserWindowOptions.ts'
import * as Platform from '../Platform/Platform.ts'

const fallbackBackground = '#1e2324'
const fallbackSymbolColor = '#74b1be'

// Board uses a light surface independently of the workbench color theme.
const boardBackground = '#ffffff'
const appearanceByName = {
  board: {
    backgroundColor: boardBackground,
    // Let the board show through while keeping dark symbols legible on dark colors and photos.
    titleBarOverlay: { color: '#ffffff66', symbolColor: '#000000' },
  },
}

const getColor = (colors: any, keys: any, fallback: any): any => {
  for (const key of keys) {
    if (colors[key]) {
      return colors[key]
    }
  }
  return fallback
}

const getColorThemeJson = async (preferences: any): Promise<any> => {
  const colorThemeId = preferences['workbench.colorTheme']
  if (!colorThemeId) {
    return {}
  }
  try {
    return await ExtensionManagementColorTheme.getColorThemeJson(colorThemeId)
  } catch {
    return {}
  }
}

export const getAppWindowOptions = async ({ preferences, preloadUrl, screenHeight, screenWidth }: any): Promise<any> => {
  const colorThemeJson = await getColorThemeJson(preferences)
  const colors = colorThemeJson.colors && typeof colorThemeJson.colors === 'object' ? colorThemeJson.colors : {}
  const background = getColor(colors, ['MainBackground'], fallbackBackground)
  const titleBarBackground = getColor(colors, ['TitleBarActiveBackground', 'TitleBarBackground', 'MainBackground'], fallbackBackground)
  const titleBarSymbolColor = getColor(
    colors,
    ['TitleBarForegroundActive', 'TitleBarForeground', 'TitleBarColor', 'TitleBarColorInactive'],
    fallbackSymbolColor,
  )
  const titleBarPreference = preferences['window.titleBarStyle']
  const titleBarless = preferences['window.titleBarless.enabled'] === true && Platform.isLinux
  const frame = titleBarless ? false : titleBarPreference !== 'custom'
  const titleBarStyle = titleBarless || titleBarPreference === 'custom' ? 'hidden' : undefined
  const zoomLevelPreference = preferences['window.zoomLevel']
  const zoomLevel = zoomLevelPreference
  const windowControlsOverlayPreference =
    (Platform.isWindows || Platform.isMacOs || Platform.isLinux) && preferences['window.controlsOverlay.enabled'] && !titleBarless

  const titleBarOverlay = windowControlsOverlayPreference
    ? {
        color: titleBarBackground,
        height: 29,
        symbolColor: titleBarSymbolColor,
      }
    : undefined

  return {
    ...GetBrowserWindowOptions.getBrowserWindowOptions({
      background,
      frame,
      height: screenHeight,
      preloadUrl,
      titleBarOverlay,
      titleBarStyle,
      width: 800,
      x: screenWidth - 800,
      y: 0,
    }),
    appearanceByName,
  }
}
