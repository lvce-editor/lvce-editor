export const boardViewId = 'chat2.views.board'

const boardPathSuffix = /\/(?:board|boards)\/?$/

export const isBoardPath = (pathname) => pathname === '/board.html' || boardPathSuffix.test(pathname)

export const getIdePath = (pathname) => (pathname === '/board.html' ? '/' : pathname.replace(boardPathSuffix, '/'))

export const isChatPath = (pathname) => pathname === '/chat.html' || /\/chat\/?$/.test(pathname)
