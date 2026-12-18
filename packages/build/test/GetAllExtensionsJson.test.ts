import { expect, test } from '@jest/globals'
import { getAllExtensionsJson } from '../src/parts/GetAllExtensionsJson/GetAllExtensionsJson.ts'

test('marks bundled extensions as builtin', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })
  const extension = extensions.find((item) => item.id === 'builtin.theme-ayu')

  expect(extension).toMatchObject({
    builtin: true,
    path: '/test-prefix/test-commit/extensions/builtin.theme-ayu',
  })
})

test('includes the built-in Erlang syntax highlighting extension', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })
  const extension = extensions.find((item) => item.id === 'builtin.language-basics-erlang')

  expect(extension).toMatchObject({
    builtin: true,
    path: '/test-prefix/test-commit/extensions/builtin.language-basics-erlang',
  })
})

test('includes the built-in Gleam syntax highlighting extension', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })
  const extension = extensions.find((item) => item.id === 'builtin.language-basics-gleam')

  expect(extension).toMatchObject({
    builtin: true,
    path: '/test-prefix/test-commit/extensions/builtin.language-basics-gleam',
  })
})

test('includes the built-in Roc syntax highlighting extension', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })
  const extension = extensions.find((item) => item.id === 'builtin.language-basics-roc')

  expect(extension).toMatchObject({
    builtin: true,
    path: '/test-prefix/test-commit/extensions/builtin.language-basics-roc',
  })
})

test('includes the built-in Zig syntax highlighting extension', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })
  const extension = extensions.find((item) => item.id === 'builtin.language-basics-zig')

  expect(extension).toMatchObject({
    builtin: true,
    path: '/test-prefix/test-commit/extensions/builtin.language-basics-zig',
  })
})

test('includes the built-in GPT Voice extension', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })
  const extension = extensions.find((item) => item.id === 'builtin.gpt-voice')

  expect(extension).toMatchObject({
    builtin: true,
    disabled: true,
    path: '/test-prefix/test-commit/extensions/builtin.gpt-voice',
  })
})

test('includes the built-in GitHub Pull Requests extension disabled by default', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })
  const extension = extensions.find((item) => item.id === 'github.pull-requests')

  expect(extension).toMatchObject({
    builtin: true,
    disabled: true,
    path: '/test-prefix/test-commit/extensions/builtin.pull-request-github',
  })
})

test('enables the built-in TypeScript language features extension by default', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })
  const extension = extensions.find((item) => item.id === 'builtin.language-features-typescript')

  expect(extension).toMatchObject({
    builtin: true,
    disabled: false,
    path: '/test-prefix/test-commit/extensions/builtin.language-features-typescript',
  })
})

test('excludes extensions that are not web compatible', async () => {
  const extensions = await getAllExtensionsJson({
    commitHash: 'test-commit',
    pathPrefix: '/test-prefix',
  })

  expect(extensions.some((item) => item.id === 'builtin.git')).toBe(false)
})
test('includes the built-in Notebook extension disabled by default', async () => {
  const extensions = await getAllExtensionsJson({ commitHash: 'test-commit', pathPrefix: '/test-prefix' })
  expect(extensions.find((item) => item.id === 'builtin.notebook')).toMatchObject({
    builtin: true,
    disabled: true,
    path: '/test-prefix/test-commit/extensions/builtin.notebook',
  })
})

test('includes the built-in Codex extension disabled by default', async () => {
  const extensions = await getAllExtensionsJson({ commitHash: 'test-commit', pathPrefix: '/test-prefix' })
  expect(extensions.find((item) => item.id === 'builtin.codex')).toMatchObject({
    builtin: true,
    disabled: true,
    path: '/test-prefix/test-commit/extensions/builtin.codex',
  })
})

test('includes the built-in Claude extension disabled by default', async () => {
  const extensions = await getAllExtensionsJson({ commitHash: 'test-commit', pathPrefix: '/test-prefix' })
  expect(extensions.find((item) => item.id === 'builtin.claude')).toMatchObject({
    builtin: true,
    disabled: true,
    path: '/test-prefix/test-commit/extensions/builtin.claude',
  })
})
