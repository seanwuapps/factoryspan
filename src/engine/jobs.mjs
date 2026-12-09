import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { classifiesAsApproval, planReadyAt, sessionIsIdle } from './approval.mjs'
import { branchOf, followReview } from './handoff.mjs'

const exec = promisify(execFile)
const intake = 'linear-intake'
const implement = 'linear-implement'
export const defaultRunModel = { providerID: 'openai', id: 'gpt-6.2-sol', variant: 'high' }
const intakeTimeoutMs = 30 * 60_000

export function openQueue(path) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS jobs (
      key TEXT PRIMARY KEY,
      issue TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'queued',
      due INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      intake_started INTEGER
    );
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      job_key TEXT NOT NULL,
      due INTEGER NOT NULL,
      expected_plan TEXT,
      handled INTEGER NOT NULL DEFAULT 0
    );
  `)
  const insert = db.prepare(
    'INSERT INTO jobs (key, issue, due) VALUES (?, ?, ?) ON CONFLICT DO NOTHING'
  )
  const select = db.prepare(`
    SELECT issue, stage, attempts, intake_started AS intakeStarted FROM jobs
    WHERE due <= ? AND stage IN ('queued', 'prepare', 'announce', 'intake', 'switch', 'implement', 'PLAN', 'await_approval', 'review', 'review_late')
    ORDER BY due, rowid LIMIT 1
  `)
  const update = db.prepare(`
    UPDATE jobs SET stage = ?, due = ?, attempts = ?, intake_started = COALESCE(intake_started, ?),
      issue = COALESCE(?, issue)
    WHERE key = ?
  `)
  const insertComment = db.prepare(`
    INSERT INTO comments (id, job_key, due, expected_plan)
    SELECT ?, key, ?, CASE WHEN stage IN ('PLAN', 'await_approval')
      THEN COALESCE(json_extract(issue, '$.followup.id'), key) END
    FROM jobs WHERE json_extract(issue, '$.issueId') = ?
    ORDER BY rowid DESC LIMIT 1 ON CONFLICT DO NOTHING
  `)
  const selectComment = db.prepare(`
    SELECT c.id, c.expected_plan AS expectedPlan, j.issue, j.stage, j.rowid = (
      SELECT max(other.rowid) FROM jobs other
      WHERE json_extract(other.issue, '$.issueId') = json_extract(j.issue, '$.issueId')
    ) AS latest
    FROM comments c JOIN jobs j ON c.job_key = j.key
    WHERE c.handled = 0 AND c.due <= ?
      AND j.stage NOT IN ('queued', 'prepare', 'announce', 'intake', 'switch', 'implement', 'review', 'review_late')
    ORDER BY c.due, c.rowid LIMIT 1
  `)
  const retryComment = db.prepare('UPDATE comments SET due = ? WHERE id = ?')
  const handledComment = db.prepare('UPDATE comments SET handled = 1 WHERE id = ?')
  const updateForComment = db.prepare(`
    UPDATE jobs SET issue = ?, stage = ?, due = ?, attempts = 0, intake_started = ? WHERE key = ?
  `)
  return {
    enqueue: (issue, now = Date.now()) =>
      insert.run(issue.key, JSON.stringify(issue), now).changes === 1,
    next(now = Date.now()) {
      const row = select.get(now)
      return row ? { ...row, issue: JSON.parse(row.issue) } : null
    },
    save(key, { stage, due = Date.now(), attempts = 0, intakeStarted = null, issue }) {
      update.run(stage, due, attempts, intakeStarted, issue ? JSON.stringify(issue) : null, key)
    },
    enqueueComment: ({ id, issueId }, now = Date.now()) =>
      insertComment.run(id, now, issueId).changes === 1,
    nextComment(now = Date.now()) {
      const row = selectComment.get(now)
      return row ? { ...row, issue: JSON.parse(row.issue) } : null
    },
    deferComment: (id, due) => retryComment.run(due, id),
    finishComment(id, next, now = Date.now()) {
      db.exec('BEGIN')
      try {
        if (next) {
          updateForComment.run(JSON.stringify(next.issue), next.stage, now, now, next.issue.key)
        }
        handledComment.run(id)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close: () => db.close(),
  }
}

export function sessionIds(key, commentId) {
  const turn = commentId?.replaceAll('-', '') ?? key
  return {
    sessionId: `ses_${key}`,
    intakeId: `msg_${turn}01`,
    implementId: `msg_${turn}02`,
  }
}

export function intakeRoute(messages, intakeId, issue) {
  const first = messages.findIndex((message) => message.type === 'user' && message.id === intakeId)
  if (first < 0) return null
  const remaining = messages.slice(first + 1)
  const nextUser = remaining.findIndex((message) => message.type === 'user')
  const turn = nextUser < 0 ? remaining : remaining.slice(0, nextUser)
  if (
    (!issue.followup && messages.slice(0, first).some((message) => message.type === 'user')) ||
    turn.some((message) => message.type === 'user' || message.type === 'agent-switched')
  )
    return 'manual'

  const idle = turn.findIndex((message) => message.type === 'idle')
  if (idle < 0) return null
  if (turn[idle].outcome !== 'succeeded') return 'intake_failed'

  const responses = turn.slice(0, idle).filter((message) => message.type === 'assistant')
  const answer = responses.at(-1)
  if (answer?.agent !== intake || answer.finish !== 'stop' || answer.error) return 'manual'
  const text =
    answer.content
      ?.filter((part) => part.type === 'text')
      .map((part) => part.text)
      .join('\n') ?? ''
  const markers = text.match(/^LINEAR_BRIDGE_ROUTE:.*$/gm) ?? []
  const lastLine = text.trim().split('\n').at(-1)
  if (markers.length !== 1 || markers[0].trim() !== lastLine) return 'manual'
  const route =
    /^LINEAR_BRIDGE_ROUTE: (ANSWERED|NEEDS_INPUT|AUTO_SIMPLE|AUTO_BUG|PLAN)$/.exec(lastLine)?.[1] ??
    'manual'

  if (nextUser >= 0) return route === 'PLAN' ? route : 'manual'
  if (route === 'AUTO_SIMPLE' || route === 'AUTO_BUG') {
    const related = (value) => value === issue.issueId || value === issue.identifier
    const tools = responses
      .flatMap((message) => message.content ?? [])
      .filter((part) => part.type === 'tool' && part.state?.status === 'completed')
    if (
      !tools.some(
        (part) => part.name === 'linear-agent_get_issue' && related(part.state.input?.id)
      ) ||
      !tools.some(
        (part) => part.name === 'linear-agent_list_comments' && related(part.state.input?.issueId)
      )
    )
      return 'manual'
  }
  return issue.followup?.planOnly && (route === 'AUTO_SIMPLE' || route === 'AUTO_BUG')
    ? 'manual'
    : route
}

export function openCodeClient({ origin, username, password, fetcher = fetch }) {
  const authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
  return async (path, { method = 'GET', body, allowMissing = false, timeoutMs = 10_000 } = {}) => {
    const response = await fetcher(`${origin}${path}`, {
      method,
      headers: { authorization, 'content-type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (response.status === 404 && allowMissing) return null
    if (!response.ok) throw new Error(`OpenCode ${method} failed (${response.status})`)
    return response.status === 204 ? null : response.json()
  }
}

export function makeWorktree({ repo, worktrees }) {
  const git = (...args) =>
    exec('git', ['-C', repo, '-c', 'core.hooksPath=/dev/null', ...args], {
      env: { PATH: process.env.PATH, HOME: process.env.HOME, GIT_TERMINAL_PROMPT: '0' },
      timeout: 90_000,
    })
  return async (issue) => {
    const branch = branchOf(issue)
    const directory = join(worktrees, issue.key)
    const { stdout } = await git('worktree', 'list', '--porcelain', '-z')
    const existing = stdout
      .split('\0\0')
      .find((entry) => entry.split('\0')[0] === `worktree ${directory}`)
    if (existing) {
      if (!existing.split('\0').includes(`branch refs/heads/${branch}`)) {
        throw new Error('Worktree exists on a different branch')
      }
    } else {
      await git('worktree', 'add', '-b', branch, directory, 'HEAD')
    }
    return directory
  }
}

function checkAssignment(issue) {
  return issue.assigneeId
    ? ` Check that the current assigneeId is ${issue.assigneeId}. If it does not match or you cannot verify it, stop and explain in this session.`
    : ''
}

function initialMessage(issue, commentApproval) {
  return `Linear bridge intake for ${issue.identifier} (${issue.issueId}): ${issue.url}

Read this issue and its comments with the linear-agent MCP. Confirm it is still in the In Progress status.${checkAssignment(issue)} Apply the linear-intake rules and report your result here. This trigger is not plan approval. For a plan, ask for a plain-language reply in this session${commentApproval ? ' or a new Linear comment' : ''}. The bridge switches agents.`
}

async function followSessionApproval(issue, ids, { api, handoff, approvalModel }, now) {
  const { sessionId, implementId } = ids
  const path = `/api/session/${sessionId}`
  const readMessages = async () => {
    const result = await api(`${path}/message?order=desc&limit=80`)
    if (!Array.isArray(result?.data)) throw new Error('OpenCode returned invalid messages')
    return result.data.toReversed()
  }
  const awaiting = { stage: 'await_approval', due: now + 15_000 }
  const started = {
    stage: handoff ? 'review' : 'implementation_started',
    due: now + 15_000,
    intakeStarted: now,
  }
  const messages = await readMessages()
  const index = messages.findLastIndex((message) => message.type === 'user')
  const reply = messages[index]
  if (reply?.id === implementId) return started
  if (!reply?.id || reply.id === issue.checkedApprovalId) return awaiting
  const previous = messages.slice(0, index).findLastIndex((message) => message.type === 'user')
  const planAt = previous < 0 ? undefined : planReadyAt(messages.slice(previous + 1, index))
  if (!(planAt <= reply.time?.created)) return awaiting
  if (!(await sessionIsIdle(api, path, sessionId))) return awaiting
  if (!(await classifiesAsApproval(api, reply.text, approvalModel))) {
    return { ...awaiting, issue: { ...issue, checkedApprovalId: reply.id } }
  }

  const session = (await api(path, { allowMissing: true }))?.data
  if (
    session?.id !== sessionId ||
    session.metadata?.linear_bridge?.key !== issue.key ||
    session.time?.archived ||
    ![intake, implement].includes(session.agent)
  )
    return awaiting
  const latest = await readMessages()
  const latestIndex = latest.findLastIndex((message) => message.type === 'user')
  const latestPrevious = latest
    .slice(0, latestIndex)
    .findLastIndex((message) => message.type === 'user')
  if (
    latest[latestIndex]?.id !== reply.id ||
    latestPrevious < 0 ||
    planReadyAt(latest.slice(latestPrevious + 1, latestIndex)) !== planAt ||
    !(await sessionIsIdle(api, path, sessionId))
  )
    return awaiting
  const post = (endpoint, body) => api(`${path}/${endpoint}`, { method: 'POST', body })
  if (session.agent !== implement) await post('agent', { agent: implement })
  await post('prompt', {
    id: implementId,
    text: `Linear bridge implementation for ${issue.identifier}: the user approved the plan in this OpenChamber session. Implement only the plan shown before the approval. Read the current issue with linear-agent and confirm it is still In Progress before editing.${checkAssignment(issue)} Verify the work. Do not commit, push, deploy, or change the issue status.`,
  })
  return started
}

export async function advance(
  job,
  { api, worktree, handoff, commentApproval, model = defaultRunModel, approvalModel },
  now = Date.now()
) {
  const { issue, stage, intakeStarted } = job
  const ids = sessionIds(issue.key, issue.followup?.id)
  const { sessionId, intakeId, implementId } = ids
  const path = `/api/session/${sessionId}`
  const post = (endpoint, body) => api(endpoint, { method: 'POST', body })
  const route = async () => {
    const order = issue.followup ? 'desc' : 'asc'
    const messages = await api(`${path}/message?order=${order}&limit=80`)
    if (!Array.isArray(messages?.data)) throw new Error('OpenCode returned invalid messages')
    return intakeRoute(
      order === 'desc' ? messages.data.toReversed() : messages.data,
      intakeId,
      issue
    )
  }

  if (stage === 'queued' && handoff) {
    await handoff.started(issue, sessionId)
    return { stage: 'prepare' }
  }
  if (stage === 'prepare' || stage === 'queued') {
    const directory = await worktree(issue)
    const locationQuery = `location%5Bdirectory%5D=${encodeURIComponent(directory)}`
    const existing = await api(path, { allowMissing: true })
    if (!existing) {
      const [intakeAgent, implementAgent, mcps] = await Promise.all([
        api(`/api/agent/${intake}?${locationQuery}`),
        api(`/api/agent/${implement}?${locationQuery}`),
        api(`/api/mcp?${locationQuery}`),
      ])
      if (
        intakeAgent?.data?.id !== intake ||
        implementAgent?.data?.id !== implement ||
        !mcps?.data?.some(
          (mcp) => mcp.name === 'linear-agent' && mcp.status?.status === 'connected'
        )
      )
        throw new Error('OpenCode needs both Linear agents and a connected linear-agent MCP')
    }
    const session =
      existing ??
      (await post('/api/session', {
        id: sessionId,
        title: `[${issue.identifier}]: ${issue.title}`,
        agent: intake,
        model,
        location: { directory },
        metadata: {
          linear_bridge: { key: issue.key },
          openchamber: {
            linked_issues: [
              {
                id: `linear:${issue.identifier}`,
                kind: 'linear',
                provider: 'linear',
                identifier: issue.identifier,
                title: issue.title,
                url: issue.url,
                linkedAt: now,
              },
            ],
          },
        },
      }))
    if (
      session?.data?.id !== sessionId ||
      session.data.agent !== intake ||
      session.data.location?.directory !== directory ||
      session.data.metadata?.linear_bridge?.key !== issue.key
    )
      throw new Error('OpenCode returned an unexpected intake session')

    const selectedModel = session.data.model
    if (selectedModel?.providerID !== model.providerID || selectedModel.id !== model.id) {
      throw new Error(`OpenCode did not select ${model.id} for the factory session`)
    }
    await post(`${path}/prompt`, { id: intakeId, text: initialMessage(issue, commentApproval) })
    return { stage: 'intake', intakeStarted: now, due: now + 2000 }
  }

  if (stage === 'announce') {
    if (handoff) {
      await handoff.started(issue, sessionId)
    }
    return { stage: 'intake' }
  }
  if (stage === 'intake') {
    const result = await route()
    if (result === 'AUTO_SIMPLE' || result === 'AUTO_BUG') return { stage: 'switch' }
    if (result === 'PLAN') {
      await handoff?.notify(
        issue,
        sessionId,
        'plan',
        commentApproval
          ? 'Plan ready: reply in OpenChamber or in a new comment here. For example: “Go ahead with the plan”.'
          : 'Plan ready: reply in OpenChamber to approve it. For example: “Go ahead with the plan”.'
      )
      return { stage: 'await_approval', due: now }
    }
    if (
      handoff &&
      (result === 'intake_failed' || (result === null && now - intakeStarted >= intakeTimeoutMs))
    ) {
      await handoff.notify(
        issue,
        sessionId,
        'blocked',
        'Blocked: intake did not finish. Check OpenChamber for details.'
      )
    }
    if (result) return { stage: result }
    if (now - intakeStarted >= intakeTimeoutMs) return { stage: 'intake_timeout' }
    return { stage: 'intake', due: now + 3000 }
  }

  if (stage === 'await_approval' || stage === 'PLAN') {
    return followSessionApproval(issue, ids, { api, handoff, approvalModel }, now)
  }
  if (['review', 'review_late'].includes(stage)) {
    return handoff ? followReview(job, { api, handoff, ids }, now) : { stage, due: now + 60_000 }
  }
  const session = await api(path)
  if (stage === 'switch') {
    if (session?.data?.agent === intake) {
      const result = await route()
      if (result !== 'AUTO_SIMPLE' && result !== 'AUTO_BUG') return { stage: 'manual' }
      await post(`${path}/agent`, { agent: implement })
    } else if (session?.data?.agent !== implement) {
      return { stage: 'manual' }
    }
    return { stage: 'implement' }
  }
  if (stage === 'implement' && session?.data?.agent === implement) {
    await post(`${path}/prompt`, {
      id: implementId,
      text: `Linear bridge implementation for ${issue.identifier}: intake cleared this task for automatic work. Before editing, read the current issue with the linear-agent MCP and confirm it is still in In Progress. Stop if it is not.${checkAssignment(issue)} Follow the scoped intake result, make the change in this worktree, and verify it. Do not commit, push, deploy, or change the issue status.`,
    })
    return handoff ? { stage: 'review', due: now + 15_000 } : { stage: 'implementation_started' }
  }
  return { stage: 'manual' }
}
