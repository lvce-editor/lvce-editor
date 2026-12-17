import { readFile } from 'node:fs/promises'
import type { Request } from '../Request/Request.ts'
import * as GetResponseInfo from '../GetResponseInfo/GetResponseInfo.ts'
import * as HttpStatusCode from '../HttpStatusCode/HttpStatusCode.ts'
import * as IsImmutable from '../IsImmutable/IsImmutable.ts'

export const getResponse = async (request: Request) => {
  const { absolutePath, headers, status } = await GetResponseInfo.getResponseInfo({ isImmutable: IsImmutable.isImmutable, request })
  const hasBody = request.method !== 'HEAD'
  if (status === HttpStatusCode.MethodNotAllowed) {
    return {
      body: 'Method not Allowed',
      hasBody,
      headers,
      status,
    }
  }
  if (status === HttpStatusCode.NotFound) {
    return {
      body: 'Not Found',
      hasBody,
      headers,
      status,
    }
  }
  if (status === HttpStatusCode.NotModifed) {
    return {
      body: '',
      hasBody: false,
      headers,
      status,
    }
  }
  // TODO maybe read content as blob
  // TODO implment buffering
  try {
    const content = await readFile(absolutePath)
    return {
      body: content,
      hasBody,
      headers,
      status,
    }
  } catch (error) {
    console.error(`[static server] response error at ${request.url} ${error}`)
    return {
      body: 'Server Error',
      hasBody: true,
      headers: {},
      status: HttpStatusCode.ServerError,
    }
  }
}
