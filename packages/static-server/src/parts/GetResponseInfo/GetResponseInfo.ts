import type { Request } from '../Request/Request.ts'
import * as GetAbsolutePath from '../GetAbsolutePath/GetAbsolutePath.ts'
import * as GetHeaders from '../GetHeaders/GetHeaders.ts'
import * as GetPathEtag from '../GetPathEtag/GetPathEtag.ts'
import * as HttpStatusCode from '../HttpStatusCode/HttpStatusCode.ts'
import { isSupportedMethod } from '../IsSupportedMethod/IsSupportedMethod.ts'
import * as MatchesEtag from '../MatchesEtag/MatchesEtag.ts'
import * as NotFoundResponse from '../NotFoundResponse/NotFoundResponse.ts'
import * as NotModifiedResponse from '../NotModifiedResponse/NotModifiedResponse.ts'

interface GetResponseInfoOptions {
  readonly applicationName?: string
  readonly isImmutable: boolean
  readonly request: Request
}

export const getResponseInfo = async ({ applicationName = 'lvce-oss', isImmutable, request }: GetResponseInfoOptions) => {
  if (!isSupportedMethod(request.method)) {
    return {
      absolutePath: '',
      headers: {},
      status: HttpStatusCode.MethodNotAllowed,
    }
  }
  const pathname = request.path || request.url?.split('?', 1)[0] || '/'
  const absolutePath = GetAbsolutePath.getAbsolutePath(pathname)
  const etag = await GetPathEtag.getPathEtag(absolutePath)
  if (!etag) {
    return NotFoundResponse.notFoundResponse
  }
  if (MatchesEtag.matchesEtag(request, etag)) {
    return NotModifiedResponse.notModifiedResponse
  }
  const headers = GetHeaders.getHeaders({ absolutePath, applicationName, etag, isForElectronProduction: false, isImmutable })
  return {
    absolutePath,
    headers,
    status: HttpStatusCode.Ok,
  }
}
