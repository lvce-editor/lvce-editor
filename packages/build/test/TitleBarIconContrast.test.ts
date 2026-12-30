import { expect, test } from '@jest/globals'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const iconPath = fileURLToPath(new URL('../../../static/icons/icon.svg', import.meta.url))

const MIN_CONTRAST = 3

// Title bar backgrounds the app uses: the dark fallback from ViewletLayout.css
// and the light startup backgrounds from StartupAppearance.css.
const TITLE_BAR_BACKGROUNDS = ['#282e2f', '#ffffff', '#faf9f6']

const parseHexColor = (hex: string): [number, number, number] => {
  const value = hex.slice(1)
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ]
}

const getRelativeLuminance = (hex: string): number => {
  const [r, g, b] = parseHexColor(hex).map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const getContrastRatio = (a: string, b: string): number => {
  const luminances = [getRelativeLuminance(a), getRelativeLuminance(b)]
  const lighter = Math.max(...luminances)
  const darker = Math.min(...luminances)
  return (lighter + 0.05) / (darker + 0.05)
}

const getIconFill = (svg: string): string => {
  const match = svg.match(/fill:\s*(#[0-9a-fA-F]{6})\b/)
  if (!match) {
    throw new Error('title bar icon must use a hex fill color')
  }
  return match[1]
}

test('title bar icon fill has enough contrast on dark and light title bars', async () => {
  const svg = await readFile(iconPath, 'utf8')
  const fill = getIconFill(svg)

  for (const background of TITLE_BAR_BACKGROUNDS) {
    expect(getContrastRatio(fill, background)).toBeGreaterThanOrEqual(MIN_CONTRAST)
  }
})
