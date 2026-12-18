import * as CrossOriginEmbedderPolicy from '../CrossOriginEmbedderPolicy/CrossOriginEmbedderPolicy.ts'
import * as CrossOriginResourcePolicy from '../CrossOriginResourcePolicy/CrossOriginResourcePolicy.ts'
import * as HttpHeader from '../HttpHeader/HttpHeader.ts'
import * as HttpStatusCode from '../HttpStatusCode/HttpStatusCode.ts'

// Cross-origin isolation headers are required so that a missing resource is
// reported as a plain 404 instead of being blocked by COEP in the browser.
export const getNotFoundResponse = (): any => {
  return {
    body: 'not-found',
    init: {
      headers: {
        [HttpHeader.CrossOriginEmbedderPolicy]: CrossOriginEmbedderPolicy.value,
        [HttpHeader.CrossOriginResourcePolicy]: CrossOriginResourcePolicy.value,
      },
      status: HttpStatusCode.NotFound,
      statusText: 'not-found',
    },
  }
}
