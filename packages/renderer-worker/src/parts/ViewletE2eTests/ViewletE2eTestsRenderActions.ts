import type { E2eState } from './ViewletE2eTestsTypes.ts'
import * as GetActionsVirtualDom from '../GetActionsVirtualDom/GetActionsVirtualDom.js'
import * as ViewletE2eTestsActions from './ViewletE2eTestsActions.ts'

export const renderActions = {
  apply(oldState: E2eState, newState: E2eState) {
    const actions = ViewletE2eTestsActions.getActions()
    const dom = GetActionsVirtualDom.getActionsVirtualDom(actions)
    return dom
  },
  isEqual(oldState: E2eState, newState: E2eState) {
    return oldState.tests === newState.tests
  },
}
