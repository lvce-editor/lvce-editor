import { expect, test } from '@jest/globals'
import { readFile } from 'node:fs/promises'

const rendererSettingsUrl = new URL('../settings.json', import.meta.url)
const defaultSettingsUrl = new URL('../../../static/config/defaultSettings.json', import.meta.url)

test('icon theme cache is available as a boolean setting enabled by default', async () => {
  const rendererSettings = JSON.parse(await readFile(rendererSettingsUrl, 'utf8'))
  const cacheSetting = rendererSettings.find(({ id }) => id === 'iconTheme.cache.enabled')

  expect(cacheSetting).toMatchObject({
    id: 'iconTheme.cache.enabled',
    type: 'boolean',
    value: true,
  })

  const defaultSettings = JSON.parse(await readFile(defaultSettingsUrl, 'utf8'))
  expect(defaultSettings['iconTheme.cache.enabled']).toBe(true)
})
