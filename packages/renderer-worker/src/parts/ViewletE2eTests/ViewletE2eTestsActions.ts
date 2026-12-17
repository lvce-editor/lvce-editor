import type { ViewletAction } from '../ViewletAction/ViewletAction.ts'
import * as ActionType from '../ActionType/ActionType.js'

export const getActions = (): readonly ViewletAction[] => {
  return [
    {
      command: 'runAll',
      icon: 'Play',
      id: 'runAll',
      type: ActionType.Button,
    },
  ]
}
