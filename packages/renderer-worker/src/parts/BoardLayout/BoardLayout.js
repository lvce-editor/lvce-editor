export const boardViewId = 'chat2.views.board'

export const isBoardPath = (pathname) => pathname === '/board.html' || /\/(?:board|boards)\/?$/.test(pathname)

export const isChatPath = (pathname) => pathname === '/chat.html' || /\/chat\/?$/.test(pathname)
