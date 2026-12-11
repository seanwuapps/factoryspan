import { mkdir, realpath } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import {
  appSetting, configuredModel, openCodeConfig, repositoryDirectory, stateDirectory,
} from '../config.ts'
import { readRuns, RUNS_PATH } from '../runs.ts'
import { runsHandler } from '../runs-http.ts'
import { defaultApprovalModel } from './approval.ts'
import { advanceComment } from './comments.ts'
import { makeHandoff } from './handoff.ts'
import { advance, defaultRunModel, makeWorktree, openCodeClient, openQueue, sessionIds } from './jobs.ts'
import type { Scope } from './types.ts'
import { isUuid, WEBHOOK_PATH, webhookHandler } from './webhook.ts'

const required = (key: string) => {
  const value = process.env[key]?.trim()
  if (!value) throw new Error(`Set ${key}`)
  return value
}
const uuid = (key: string) => {
  const value = required(key)
  if (!isUuid(value)) throw new Error(`${key} must be a UUID`)
  return value
}

export async function runServer({ check = false } = {}) {
  const secret = required('LINEAR_WEBHOOK_SECRET')
  const scope: Scope = {
    organizationId: uuid('LINEAR_ORGANIZATION_ID'),
    actorId: uuid('LINEAR_ACTOR_ID'),
    operatorEmail: process.env.LINEAR_BRIDGE_OPERATOR_EMAIL?.trim().toLowerCase(),
    teamId: uuid('LINEAR_TEAM_ID'),
    statusId: uuid('LINEAR_IN_PROGRESS_ID'),
    assigneeId: uuid('LINEAR_ASSIGNEE_ID'),
  }
  const port = Number(process.env.LINEAR_BRIDGE_PORT ?? 3490)
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error('Invalid LINEAR_BRIDGE_PORT')

  const repo = await repositoryDirectory()
  const state = stateDirectory()
  const database = join(state, 'queue.sqlite')
  const model = configuredModel('MODEL', defaultRunModel)
  const approvalModel = configuredModel('APPROVAL_MODEL', defaultApprovalModel)
  const runList = runsHandler({
    token: appSetting('API_TOKEN')?.trim(),
    listRuns: (limit) => readRuns(database, limit),
  })
  const handoffConfig = process.env.LINEAR_BRIDGE_GITHUB_REPO?.trim()
    ? {
        githubRepo: required('LINEAR_BRIDGE_GITHUB_REPO'),
        githubToken: required('LINEAR_BRIDGE_GITHUB_TOKEN'),
        linearKey: required('LINEAR_BRIDGE_LINEAR_API_KEY'),
        sessionOrigin: required('LINEAR_BRIDGE_OPENCHAMBER_ORIGIN'),
      }
    : undefined
  const api = openCodeClient(openCodeConfig())
  const info = await api<{ version?: string }>('/api/info').catch((error: unknown) => {
    if (error instanceof Error && error.message === 'OpenCode GET failed (401)') {
      throw new Error(
        'OpenCode rejected the credentials (401). Check LINEAR_BRIDGE_OPENCODE_USERNAME and LINEAR_BRIDGE_OPENCODE_PASSWORD.',
        { cause: error }
      )
    }
    throw error
  })
  if (!/^2\./.test(info?.version ?? '')) throw new Error('SpinningCogs requires OpenCode V2.')

  if (check) {
    console.info('SpinningCogs: target checkout and OpenCode authentication passed.')
    return
  }

  process.umask(0o077)
  const worktrees = join(state, 'worktrees')
  await mkdir(worktrees, { recursive: true, mode: 0o700 })
  const worktreeRoot = await realpath(worktrees)
  const worktree = makeWorktree({ repo, worktrees: worktreeRoot })
  const handoff = handoffConfig
    ? makeHandoff({ api, worktrees: worktreeRoot, scope, ...handoffConfig })
    : undefined
  const queue = openQueue(database)
  const commentApproval = Boolean(handoff && scope.operatorEmail)
  const receive = webhookHandler({
    secret,
    scope,
    enqueue: queue.enqueue,
    enqueueComment: commentApproval ? queue.enqueueComment : undefined,
  })
  const server = createServer(
    { requestTimeout: 4000, headersTimeout: 3000, connectionsCheckingInterval: 1000 },
    (req, res) => {
      if (req.url?.split('?', 1)[0] === RUNS_PATH) return runList(req, res)
      return receive(req, res)
    }
  )
  await new Promise<void>((ready, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', ready)
  }).catch((error) => {
    queue.close()
    throw error
  })
  console.info(`Linear receiver listening at http://127.0.0.1:${port}${WEBHOOK_PATH}`)

  let stopping = false
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      stopping = true
      server.close()
    })
  }
  while (!stopping) {
    const job = queue.next()
    if (!job) {
      const comment = commentApproval ? queue.nextComment() : null
      if (comment && handoff) {
        try {
          const next = comment.latest
            ? await advanceComment(comment, { api, handoff, worktrees: worktreeRoot, approvalModel })
            : null
          if (next && 'wait' in next) queue.deferComment(comment.id, Date.now() + 15_000)
          else {
            queue.finishComment(comment.id, next)
            if (next) console.info(comment.issue.identifier, 'comment', next.stage)
          }
        } catch {
          queue.deferComment(comment.id, Date.now() + 60_000)
          console.error(
            comment.issue.identifier,
            'Linear comment could not be processed; will retry'
          )
        }
        continue
      }
      await setTimeout(1000)
      continue
    }
    const { issue } = job
    const { sessionId } = sessionIds(issue.key)
    try {
      const next = await advance(job, { api, worktree, handoff, commentApproval, model, approvalModel })
      queue.save(issue.key, next)
      if (next.stage !== job.stage) console.info(issue.identifier, sessionId, next.stage)
    } catch (error) {
      const attempts = job.attempts + 1
      const due = Date.now() + Math.min(300_000, 2000 * 2 ** Math.min(attempts, 8))
      queue.save(issue.key, { stage: job.stage, due, attempts })
      // Do not log bodies, agent output, or underlying Git command output.
      const reason = error instanceof Error
        ? /^(?:OpenCode |api\.github\.com returned |api\.linear\.app returned )/.test(error.message)
          ? error.message
          : error.name
        : 'Unknown error'
      console.error(issue.identifier, sessionId, job.stage, `attempt=${attempts}`, reason)
    }
  }
  queue.close()
}
