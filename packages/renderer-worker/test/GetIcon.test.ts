import { expect, jest, test } from '@jest/globals'
import * as DirentType from '../src/parts/DirentType/DirentType.js'
import * as GetIcon from '../src/parts/GetIcon/GetIcon.js'

jest.unstable_mockModule('../src/parts/Languages/Languages.js', () => {
  return {
    getLanguageId: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

const Languages = await import('../src/parts/Languages/Languages.js')

test.skip('getIcon - match by lowerCase file name', () => {
  // @ts-ignore
  IconThemeState.setTheme({
    extensionPath: '',
    json: {
      fileNames: {
        license: 'f_license',
      },
      iconDefinitions: {
        f_license: '/test/file_license.svg',
      },
    },
  })
  expect(
    GetIcon.getIcon({
      name: 'license',
      type: DirentType.File,
    }),
  ).toBe('/remote/test/file_license.svg')
})

test.skip('getIcon - match by upperCase file name', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileNames: {
      license: 'f_license',
    },
    iconDefinitions: {
      f_license: '/test/file_license.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'LICENSE',
      type: DirentType.File,
    }),
  ).toBe('/remote/test/file_license.svg')
})

test.skip('getIcon - match by lowerCase folder name', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    folderNames: {
      test: 'fd_test',
    },
    iconDefinitions: {
      fd_test: '/test/folder_test.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'test',
      type: DirentType.Directory,
    }),
  ).toBe('/remote/test/folder_test.svg')
})

test.skip('getIcon - match by upperCase folder name', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    folderNames: {
      test: 'fd_test',
    },
    iconDefinitions: {
      fd_test: '/test/folder_test.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'TEST',
      type: DirentType.Directory,
    }),
  ).toBe('/remote/test/folder_test.svg')
})

test.skip('getIcon - match by file extension', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileExtensions: {
      test: 'f_test',
    },
    fileNames: {},
    iconDefinitions: {
      f_test: '/test/file_test.svg',
    },
    languageIds: {},
  }
  expect(
    GetIcon.getIcon({
      name: 'abc.test',
      type: DirentType.File,
    }),
  ).toBe('/remote/test/file_test.svg')
})

test.skip('getIcon - match by lowercase file extension', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileExtensions: {
      test: 'f_test',
    },
    fileNames: {},
    iconDefinitions: {
      f_test: '/test/file_test.svg',
    },
    languageIds: {},
  }
  expect(
    GetIcon.getIcon({
      name: 'abc.Test',
      type: DirentType.File,
    }),
  ).toBe('/remote/test/file_test.svg')
})

test.skip('getIcon - match by file extension but icon theme has no fileNames property', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileExtensions: {
      test: 'f_test',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'abc.test',
      type: DirentType.File,
    }),
  ).toBe('f_test')
})

test.skip('getIcon - match by file extension but icon theme has no languages property', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileExtensions: {
      test: 'f_test',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'abc.test',
      type: DirentType.File,
    }),
  ).toBe('f_test')
})

test.skip('getIcon - match by folder name expanded', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    folderNamesExpanded: {
      api: 'fd_api_open',
    },
    iconDefinitions: {
      fd_api_open: '/test/folder_api_open.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'api',
      type: DirentType.DirectoryExpanded,
    }),
  ).toBe('/remote/test/folder_api_open.svg')
})

test.skip('getIcon - error - directory not in definitions', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    iconDefinitions: {
      _file: '/test/file.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'api',
      type: DirentType.Directory,
    }),
  ).toBe('')
})

test.skip('getIcon - error - directory expanded not in definitions', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    iconDefinitions: {
      _folder_open: '/test/folder_open.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'api',
      type: DirentType.DirectoryExpanded,
    }),
  ).toBe('/remote/test/folder_open.svg')
})

test.skip('getIcon - symlink', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    iconDefinitions: {
      _file: '/test/file.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'a',
      type: DirentType.Symlink,
    }),
  ).toBe('/remote/test/file.svg')
})

test.skip('getIcon - socket', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    iconDefinitions: {
      _file: '/test/file.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'a',
      type: DirentType.Socket,
    }),
  ).toBe('/remote/test/file.svg')
})

test.skip('getIcon - file extension should have priority over language id', () => {
  // @ts-ignore
  Languages.getLanguageId.mockImplementation(() => {
    return 'xml'
  })
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileExtensions: {
      svg: 'f_svg',
    },
    fileNames: {},
    folderNames: {
      test: 'fd_test',
    },
    iconDefinitions: {
      f_svg: '/test/file_svg.svg',
    },
    languageIds: {
      xml: 'f_xml',
    },
  }
  expect(
    GetIcon.getIcon({
      name: '/test/file.svg',
      type: DirentType.File,
    }),
  ).toBe('/remote/test/file_svg.svg')
})

test.skip('getIcon - symbolic link to file', () => {
  // @ts-ignore
  Languages.getLanguageId.mockImplementation(() => {
    return ''
  })
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileExtensions: {},
    fileNames: {
      '.nvmrc': '_f_nvmrc',
    },
    folderNames: {},
    iconDefinitions: {
      _f_nvmrc: '/test/file_nvmrc.svg',
    },
    languageIds: {},
  }
  expect(
    GetIcon.getIcon({
      name: '.nvmrc',
      type: DirentType.SymLinkFile,
    }),
  ).toBe('/remote/test/file_nvmrc.svg')
})

test.skip('getIcon - no fileNames property', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    iconDefinitions: {
      _file: '/test/file.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'test',
      type: DirentType.File,
    }),
  ).toBe('/remote/test/file.svg')
})

test.skip('getIcon - character device', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    iconDefinitions: {
      _file: '/test/file.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'null',
      type: DirentType.CharacterDevice,
    }),
  ).toBe('/remote/test/file.svg')
})

test.skip('getIcon - block device', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    iconDefinitions: {
      _file: '/test/file.svg',
    },
  }
  expect(
    GetIcon.getIcon({
      name: 'null',
      type: DirentType.BlockDevice,
    }),
  ).toBe('/remote/test/file.svg')
})

test.skip('getFileIcon - match by long extension', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileExtensions: { 'd.ts': '_f_dts', ts: '_f_ts' },
    iconDefinitions: {
      _f_dts: '/test/file_dts.svg',
      _f_ts: '/test/file_ts.svg',
    },
  }
  expect(GetIcon.getFileIcon({ name: 'test.d.ts' })).toBe('/remote/test/file_dts.svg')
})

test.skip('getFileIcon - fall back to shortest extension', () => {
  // @ts-ignore
  IconThemeState.state.iconTheme = {
    fileExtensions: { png: '_f_png' },
    iconDefinitions: {
      _f_png: '/test/file_png.svg',
    },
  }
  expect(GetIcon.getFileIcon({ name: 'test.snap.png' })).toBe('/remote/test/file_png.svg')
})
