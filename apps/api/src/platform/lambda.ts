// Entrada da Lambda: evento do API Gateway HTTP API (payload 2.0) → roteador.
import { lowerHeaders } from './http.ts'
import type { Dispatch } from './dispatch.ts'

interface HttpApiEvent {
  rawPath: string
  headers?: Record<string, string>
  queryStringParameters?: Record<string, string>
  body?: string
  isBase64Encoded?: boolean
  requestContext: { http: { method: string } }
}

export const createLambda = (dispatch: Dispatch) => (event: HttpApiEvent) => dispatch({
  method: event.requestContext.http.method,
  path: event.rawPath,
  headers: lowerHeaders(event.headers),
  query: event.queryStringParameters ?? {},
  rawBody: event.body == null ? null : event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf-8') : event.body,
})
