import * as Preferences from '../Preferences/Preferences.js'

export const hasFunctionalRender = true

const renderTerminal = {
  apply(oldState, newState) {
    return ['setTerminal', newState.uid, Preferences.get('terminal.cursorBlink') === true]
  },
  isEqual(oldState, newState) {
    return oldState.uid === newState.uid && oldState.xtermMounted === newState.xtermMounted
  },
}

export const render = [renderTerminal]
