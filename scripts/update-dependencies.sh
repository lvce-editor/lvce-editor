#!/bin/bash

set -e

cd $(dirname "$0")
cd ..

command_exists(){
  command -v "$1" &> /dev/null
}

if ! command_exists "ncu"; then
    echo "npm-check-updates is not installed"
    npm i -g npm-check-updates
else
    echo "ncu is installed"
fi

function updateDependencies {
  echo "updating dependencies..."
  OUTPUT=`ncu -u --cooldown 7 --reject "@lvce-editor/*" -x msw -x @types/node -x rollup -x electron-unhandled -x electron -x execa -x electron-builder -x jest -x jest-environment-jsdom -x typescript -x @babel/preset-typescript`
  OUTPUT_LVCE=`ncu -u --filter "@lvce-editor/*"`
  # ncu prints 'All dependencies not in cooldown match the latest package versions'
  # with --cooldown and 'No dependencies.' when the filter matches nothing
  SUB='match the latest package versions'
  NO_DEPS='No dependencies'
  if [[ "$OUTPUT" == *"$SUB"* || "$OUTPUT" == *"$NO_DEPS"* ]] && [[ "$OUTPUT_LVCE" == *"$SUB"* || "$OUTPUT_LVCE" == *"$NO_DEPS"* ]]; then
    echo "$OUTPUT"
    echo "$OUTPUT_LVCE"
  else
    rm -rf node_modules package-lock.json dist
    npm install
  fi
}

                                                       updateDependencies             &&
cd packages/build                                   && updateDependencies && cd ../.. &&
cd packages/extension-host-worker-tests             && updateDependencies && cd ../.. &&
cd packages/main-process                            && updateDependencies && cd ../.. &&
cd packages/renderer-worker                         && updateDependencies && cd ../.. &&
cd packages/server                                  && updateDependencies && cd ../.. &&
cd packages/shared-process                          && updateDependencies && cd ../.. &&
cd packages/static-server                           && updateDependencies && cd ../.. &&


echo "Great Success!"

sleep 2
