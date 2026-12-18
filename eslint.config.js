import { defineConfig } from 'eslint/config'
import * as config from '@lvce-editor/eslint-config'

const disableConfiguredRules = (prefix) => {
  const entries = config.default.flatMap((item) => Object.keys(item.rules || {}))
  return Object.fromEntries(entries.filter((rule) => rule.startsWith(prefix)).map((rule) => [rule, 'off']))
}

export default defineConfig([
  ...config.default,
  ...config.recommendedVirtualDom,
  ...config.recommendedTsconfig,
  ...config.recommendedActions,
  ...config.recommendedRegex,
  ...config.recommendedQuickPickCss,
  {
    files: ['packages/shared-process/**/*.{ts,js}'],
    rules: {
      ...disableConfiguredRules('@cspell/'),
      ...disableConfiguredRules('jest/'),
      ...disableConfiguredRules('regex/'),
      ...disableConfiguredRules('sonarjs/'),
      ...disableConfiguredRules('unicorn/'),
      '@typescript-eslint/no-deprecated': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/no-implied-eval': 'off',
      '@typescript-eslint/no-misused-promises': 'off',
      '@typescript-eslint/prefer-readonly-parameter-types': 'off',
      '@typescript-eslint/prefer-promise-reject-errors': 'off',
      'no-console': 'off',
      'no-empty': 'off',
      'no-restricted-syntax': 'off',
      'no-unassigned-vars': 'off',
      'no-useless-escape': 'off',
      'prefer-destructuring': 'off',
      'prefer-const': 'off',
      'regex/hoist-regex': 'error',
      'virtual-dom/no-object-attribute-values': 'off',
      'virtual-dom/prefer-state-destructuring': 'off',
      // Legacy shared-process code: typing every any and replacing every ts-comment is out of scope
      // for the eslint-config 19 update (about 2200 sites).
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      // Many guards check untyped runtime input (process.env, Electron and IPC payloads) typed as always set.
      '@typescript-eslint/no-unnecessary-condition': 'off',
      // shared-process owns the low-level IPC layer; moving it to @lvce-editor/rpc is a separate migration.
      'rpc/no-low-level-rpc-packages': 'off',
      'rpc/no-manual-json-rpc-messages': 'off',
    },
  },
  {
    // These tests wait on real child processes, file watchers and timers.
    files: ['packages/shared-process/test/**/*.{ts,js}'],
    rules: {
      'unit-test/no-real-timers': 'off',
    },
  },
])
