export const privateHeaders = { 'Cache-Control': 'private, no-store' }

export function jsonError(
  error: string,
  status: number,
  extraHeaders?: HeadersInit,
) {
  const headers = new Headers(extraHeaders)
  headers.set('Cache-Control', privateHeaders['Cache-Control'])
  return Response.json({ error }, { status, headers })
}

export function mutationRequestError(request: Request, origin: string) {
  if (
    request.headers.get('origin') !== origin ||
    request.headers.get('sec-fetch-site') === 'cross-site'
  ) {
    return jsonError('untrusted_origin', 403)
  }
  const contentType = request.headers.get('content-type')?.split(';')[0]
  if (contentType?.trim().toLowerCase() !== 'application/json') {
    return jsonError('unsupported_media_type', 415)
  }
}
