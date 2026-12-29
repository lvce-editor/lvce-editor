const authCallbackPathSuffix = /\/auth\/callback(?:\.html|\/)?$/

export const isAuthCallbackPath = (pathname: string): boolean => authCallbackPathSuffix.test(pathname)

export const getAppUrl = (callbackHref: string): string => {
  const { origin, pathname } = new URL(callbackHref)
  return `${origin}${pathname.replace(authCallbackPathSuffix, '')}/`
}
