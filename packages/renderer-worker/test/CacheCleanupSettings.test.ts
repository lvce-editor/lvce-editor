import { readFile } from 'node:fs/promises'
import { expect, test } from '@jest/globals'

const rendererSettingsUrl = new URL('../settings.json', import.meta.url)
const defaultSettingsUrl = new URL('../../../static/config/defaultSettings.json', import.meta.url)

test('cache cleanup is available as a boolean setting enabled by default', async () => {
  const rendererSettings = JSON.parse(await readFile(rendererSettingsUrl, 'utf8'))
  const cleanupSetting = rendererSettings.find(({ id }) => id === 'cache.cleanup.enabled')

  expect(cleanupSetting).toMatchObject({
    id: 'cache.cleanup.enabled',
    type: 'boolean',
    value: true,
  })

  const defaultSettings = JSON.parse(await readFile(defaultSettingsUrl, 'utf8'))
  expect(defaultSettings['cache.cleanup.enabled']).toBe(true)
})
