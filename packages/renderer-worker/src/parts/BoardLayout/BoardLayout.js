export const boardViewId = 'chat2.views.board'

const boardPathSuffix = /\/(?:board|boards)\/?$/

export const isBoardPath = (pathname) => boardPathSuffix.test(pathname)

export const getIdePath = (pathname) => pathname.replace(boardPathSuffix, '/')
