import * as AuthWorker from '../AuthWorker/AuthWorker.js'
import * as AuthCallbackPath from '../AuthCallbackPath/AuthCallbackPath.ts'
import * as Preferences from '../Preferences/Preferences.js'
import * as Product from '../Product/Product.js'

const getInitialBackendUrl = () => {
  return Preferences.get('layout.backendUrl') || Product.getBackendUrl()
}

const signInErrorMessage = 'Sign in could not be completed. Please try again.'

export const handleAuthCallback = (href) => {
  return AuthWorker.handleCallback(getInitialBackendUrl(), href).catch(() => {
    return {
      message: signInErrorMessage,
      returnUrl: AuthCallbackPath.getAppUrl(href),
      type: 'error',
    }
  })
}

export const initializeAuth = (platform, href) => {
  return AuthWorker.initialize(getInitialBackendUrl(), platform, href).catch(() => {
    return {
      authAccessToken: '',
      authErrorMessage: signInErrorMessage,
      userName: '',
      userState: 'loggedOut',
    }
  })
}
