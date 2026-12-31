export const boardViewId = 'boards.views.board'

export const boardLayoutCommand = 'boards.showBoardLayout'

// Layouts saved before Boards had its own namespace.
const legacyBoardViewId = 'chat2.views.board'

export const migrateBoardViewId = (viewId) => (viewId === legacyBoardViewId ? boardViewId : viewId)

const boardPathSuffix = /\/(?:board|boards)\/?$/

export const isBoardPath = (pathname) => pathname === '/board.html' || boardPathSuffix.test(pathname)

export const getIdePath = (pathname) => (pathname === '/board.html' ? '/' : pathname.replace(boardPathSuffix, '/'))

export const isChatPath = (pathname) => pathname === '/chat.html' || /\/chat\/?$/.test(pathname)
