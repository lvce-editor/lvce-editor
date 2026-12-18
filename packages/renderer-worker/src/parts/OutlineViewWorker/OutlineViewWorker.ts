import * as GetOrCreateWorker from '../GetOrCreateWorker/GetOrCreateWorker.js'
import { launchOutlineViewWorker } from '../LaunchOutlineViewWorker/LaunchOutlineViewWorker.ts'

const worker = GetOrCreateWorker.getOrCreateWorker(launchOutlineViewWorker)

export const invoke = worker.invoke.bind(worker)
export const invokeAndTransfer = worker.invokeAndTransfer.bind(worker)
export const restart = worker.restart.bind(worker)
