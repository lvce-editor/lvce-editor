import type { ServerResponse } from 'node:http'
import type { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export const pipelineResponse = async (response: ServerResponse, stream: Readable): Promise<void> => {
  await pipeline(stream, response)
}
