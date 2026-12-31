// The bundled Boards extension still uses its previous ids. Newer releases own the `boards` namespace.
export const boardViewId = 'chat2.views.board'

const boardViewIds = [boardViewId, 'boards.views.board']

const boardLayoutCommands = ['boards.showBoardLayout', 'chat2.showBoardLayout']

export const boardActivationEvents = boardLayoutCommands.map((id) => `onCommand:${id}`)

export const isBoardView = (viewId) => boardViewIds.includes(viewId)

export const isBoardLayoutCommand = (id) => boardLayoutCommands.includes(id)

export const getBoardLayoutCommand = (commandIds) => boardLayoutCommands.find((id) => commandIds.includes(id))

const boardPathSuffix = /\/(?:board|boards)\/?$/

export const isBoardPath = (pathname) => pathname === '/board.html' || boardPathSuffix.test(pathname)

export const getIdePath = (pathname) => (pathname === '/board.html' ? '/' : pathname.replace(boardPathSuffix, '/'))

export const isChatPath = (pathname) => pathname === '/chat.html' || /\/chat\/?$/.test(pathname)
