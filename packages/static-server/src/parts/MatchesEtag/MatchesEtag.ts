import type { Request } from '../Request/Request.ts'
import * as HttpHeader from '../HttpHeader/HttpHeader.ts'

export const matchesEtag = (request: Request, etag: string): boolean => {
  return request.headers?.[HttpHeader.IfNotMatch] === etag
}
