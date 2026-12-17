import type { E2eTestState } from './ViewletE2eTestTypes.ts'
import * as GetE2eTestVirtualDom from '../GetE2eTestVirtualDom/GetE2eTestVirtualDom.ts'

export const hasFunctionalRender = true

export const hasFunctionalRootRender = true

const renderElements = {
  apply(oldState: E2eTestState, newState: E2eTestState) {
    const dom = GetE2eTestVirtualDom.getE2eTestVirtualDom(newState.content)
    return ['Viewlet.setDom2', dom]
  },
  isEqual(oldState: E2eTestState, newState: E2eTestState) {
    return oldState.name === newState.name && oldState.content === newState.content
  },
}

const renderIframe = {
  apply(oldState: E2eTestState, newState: E2eTestState) {
    return ['setIframe', newState.iframeSrc, newState.iframeSandbox]
  },
  isEqual(oldState: E2eTestState, newState: E2eTestState) {
    return oldState.iframeSrc === newState.iframeSrc && oldState.iframeSandbox === newState.iframeSandbox
  },
}

const renderPreviewTransform = {
  apply(oldState: E2eTestState, newState: E2eTestState) {
    return ['setPreviewTransform', newState.previewTransform]
  },
  isEqual(oldState: E2eTestState, newState: E2eTestState) {
    return oldState.previewTransform === newState.previewTransform
  },
}

export const render = [renderElements, renderIframe, renderPreviewTransform]
