import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http'
import { parseRunLimit, type readRuns } from './runs.ts'

export function runsHandler({ token, listRuns }: {
  token?: string
  listRuns: (limit: number) => ReturnType<typeof readRuns>
}) {
  if (token && !/^[A-Za-z0-9_-]{32,}$/.test(token)) {
    throw new Error('SPINNINGCOGS_API_TOKEN must have at least 32 URL-safe characters.')
  }
  const hash = (value: string) => createHash('sha256').update(value).digest()
  const expected = token ? hash(`Bearer ${token}`) : null

  return (req: IncomingMessage, res: ServerResponse) => {
    const respond = (status: number, body: object, headers: OutgoingHttpHeaders = {}) => {
      res.writeHead(status, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        ...headers,
      }).end(JSON.stringify(body))
    }

    if (!expected) return respond(404, { error: 'not_found' })
    if (!timingSafeEqual(expected, hash(req.headers.authorization ?? ''))) {
      return respond(401, { error: 'unauthorized' }, { 'www-authenticate': 'Bearer' })
    }
    if (req.method !== 'GET') {
      return respond(405, { error: 'method_not_allowed' }, { allow: 'GET' })
    }

    let limit
    try {
      const params = new URL(req.url ?? '', 'http://127.0.0.1').searchParams
      if ([...params.keys()].some((key) => key !== 'limit') || params.getAll('limit').length > 1) {
        return respond(400, { error: 'invalid_query' })
      }
      limit = parseRunLimit(params.get('limit') ?? undefined)
    } catch {
      return respond(400, { error: 'invalid_query' })
    }
    try {
      return respond(200, { runs: listRuns(limit) })
    } catch {
      console.error('SpinningCogs could not read the run list.')
      return respond(500, { error: 'run_list_unavailable' })
    }
  }
}
