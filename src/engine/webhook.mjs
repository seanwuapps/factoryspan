import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const WEBHOOK_PATH = '/webhooks/linear'
export const isUuid = (value) =>
  typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
export const isIssueIdentifier = (value) =>
  typeof value === 'string' && /^[A-Z][A-Z0-9]{0,31}-[1-9]\d{0,15}$/.test(value)

const maxBodyBytes = 1024 * 1024
const maxAgeMs = 60_000

export function issueTransition(payload, scope) {
  if (
    payload?.type !== 'Issue' ||
    payload.action !== 'update' ||
    payload.organizationId !== scope.organizationId ||
    payload.actor?.id !== scope.actorId ||
    payload.actor.type !== 'user' ||
    payload.data?.teamId !== scope.teamId ||
    payload.data.stateId !== scope.statusId ||
    payload.data.assigneeId !== scope.assigneeId
  ) {
    return null
  }

  const { data } = payload
  const previous = payload.updatedFrom ?? {}
  const previousState = Object.hasOwn(previous, 'stateId') ? previous.stateId : data.stateId
  const previousAssignee = Object.hasOwn(previous, 'assigneeId')
    ? previous.assigneeId
    : data.assigneeId
  if (previousState === scope.statusId && previousAssignee === scope.assigneeId) return null

  const address = payload.url ?? data.url
  const url = typeof address === 'string' && URL.canParse(address) ? new URL(address) : null
  if (
    !isUuid(data.id) ||
    !isIssueIdentifier(data.identifier) ||
    typeof data.title !== 'string' ||
    !url ||
    url.origin !== 'https://linear.app' ||
    url.username ||
    url.password ||
    !url.pathname
      .split('/')
      .some(
        (part, index, parts) =>
          part.toUpperCase() === data.identifier && parts[index - 1] === 'issue'
      ) ||
    typeof data.updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(data.updatedAt))
  ) {
    throw new Error('invalid_issue_transition')
  }

  // A retry or a second webhook can have a different delivery ID for the same change.
  const key = createHash('sha256')
    .update(
      JSON.stringify([payload.organizationId, data.id, data.stateId, Date.parse(data.updatedAt)])
    )
    .digest('hex')
    .slice(0, 32)

  return {
    key,
    issueId: data.id,
    assigneeId: data.assigneeId,
    identifier: data.identifier,
    title:
      data.title
        .replace(/\p{Cc}/gu, ' ')
        .trim()
        .slice(0, 300) || data.identifier,
    url: `${url.origin}${url.pathname}`,
  }
}

export function commentCreated(payload, scope) {
  if (
    payload?.type !== 'Comment' ||
    payload.action !== 'create' ||
    payload.organizationId !== scope.organizationId ||
    payload.actor?.type !== 'user' ||
    payload.actor.id !== scope.actorId ||
    payload.actor.id === scope.assigneeId ||
    payload.data?.userId !== scope.actorId ||
    !isUuid(payload.data.id) ||
    !isUuid(payload.data.issueId)
  )
    return null
  return { id: payload.data.id, issueId: payload.data.issueId }
}

export function webhookHandler({ secret, scope, enqueue, enqueueComment, now = Date.now }) {
  return async (req, res) => {
    const respond = (status) => res.writeHead(status).end()
    if (req.url !== WEBHOOK_PATH) return respond(404)
    if (req.method !== 'POST') return respond(405)

    const signature = req.headers['linear-signature']
    if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/i.test(signature)) {
      return respond(401)
    }
    if (Number(req.headers['content-length']) > maxBodyBytes) return respond(413)

    const chunks = []
    let size = 0
    try {
      // Do not destroy the socket before Node sends a 413 response.
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length
        if (size > maxBodyBytes) {
          res.setHeader('Connection', 'close')
          return respond(413)
        }
        chunks.push(chunk)
      }
    } catch {
      return respond(400)
    }
    const body = Buffer.concat(chunks)
    const expected = createHmac('sha256', secret).update(body).digest()
    if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return respond(401)

    let job
    let comment
    try {
      const payload = JSON.parse(body.toString('utf8'))
      const timestamp = payload?.webhookTimestamp
      if (!Number.isSafeInteger(timestamp) || Math.abs(now() - timestamp) > maxAgeMs) {
        return respond(401)
      }
      job = issueTransition(payload, scope)
      if (enqueueComment) comment = commentCreated(payload, scope)
    } catch {
      return respond(400)
    }
    try {
      if (job) enqueue(job)
      if (comment) enqueueComment(comment)
      return respond(200)
    } catch {
      console.error('Linear webhook: could not save delivery')
      return respond(503)
    }
  }
}
