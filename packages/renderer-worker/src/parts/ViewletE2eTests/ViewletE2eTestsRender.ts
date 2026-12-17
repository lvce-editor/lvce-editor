import type { E2eState } from './ViewletE2eTestsTypes.ts'
import * as GetE2eTestsVirtualDom from '../GetE2eTestsVirtualDom/GetE2eTestsVirtualDom.ts'
import * as GetVisibleE2eTests from '../GetVisibleE2eTests/GetVisibleE2eTests.ts'

export const hasFunctionalRender = true

export const hasFunctionalRootRender = true

const renderTests = {
  apply(oldState: E2eState, newState: E2eState) {
    const visible = GetVisibleE2eTests.getVisibleE2eTests(newState.tests, newState.index)
    const dom = GetE2eTestsVirtualDom.getE2eTestsVirtualDom(visible)
    return ['Viewlet.setDom2', dom]
  },
  isEqual(oldState: E2eState, newState: E2eState) {
    return oldState.tests === newState.tests && oldState.index === newState.index
  },
}

const renderIframe = {
  apply(oldState: E2eState, newState: E2eState) {
    return ['setIframe', newState.iframeSrc, newState.sandbox]
  },
  isEqual(oldState: E2eState, newState: E2eState) {
    return oldState.iframeSrc === newState.iframeSrc && oldState.sandbox === newState.sandbox
  },
}

const renderMessagePort = {
  apply(oldState: E2eState, newState: E2eState) {
    return ['setPort', newState.portId, newState.iframeOrigin]
  },
  isEqual(oldState: E2eState, newState: E2eState) {
    return oldState.portId === newState.portId && oldState.iframeOrigin === newState.iframeOrigin
  },
}

export const render = [renderTests, renderIframe, renderMessagePort]
