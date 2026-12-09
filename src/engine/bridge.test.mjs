import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { advance, intakeRoute, makeWorktree, openQueue, sessionIds } from './jobs.mjs'
import { issueTransition, WEBHOOK_PATH, webhookHandler } from './webhook.mjs'

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const scope = {
  organizationId: id(1),
  actorId: id(2),
  teamId: id(3),
  statusId: id(4),
  assigneeId: id(11),
}
const now = Date.parse('2026-12-03T14:00:00Z')
const issueEvent = {
  type: 'Issue',
  action: 'update',
  organizationId: scope.organizationId,
  actor: { type: 'user', id: scope.actorId },
  updatedFrom: { stateId: id(5) },
  data: {
    id: id(6),
    identifier: 'GYM-123',
    title: 'Fix a training timer',
    description: 'Do not persist the full event',
    teamId: scope.teamId,
    stateId: scope.statusId,
    assigneeId: scope.assigneeId,
    updatedAt: '2026-12-03T14:00:00.000Z',
  },
  url: 'https://linear.app/gympt/issue/GYM-123/fix-a-timer',
  webhookTimestamp: now,
}
const issue = issueTransition(issueEvent, scope)
const ids = sessionIds(issue.key)
const sessionPath = `/api/session/${ids.sessionId}`

test('an update must newly meet both the status and assignee requirements', () => {
  for (const patch of [
    { type: 'Comment' },
    { action: 'create' },
    { organizationId: id(7) },
    { actor: null },
    { actor: { type: 'integration', id: scope.actorId } },
    { actor: { type: 'user', id: id(8) } },
    { updatedFrom: { title: 'old title' } },
    { updatedFrom: { stateId: scope.statusId } },
    { updatedFrom: { assigneeId: scope.assigneeId } },
    { data: { ...issueEvent.data, teamId: id(9) } },
    { data: { ...issueEvent.data, stateId: id(10) } },
    { data: { ...issueEvent.data, assigneeId: id(12) } },
    { data: { ...issueEvent.data, assigneeId: null, delegateId: scope.assigneeId } },
    { updatedFrom: { assigneeId: null }, data: { ...issueEvent.data, stateId: id(5) } },
  ]) {
    assert.equal(issueTransition({ ...issueEvent, ...patch }, scope), null)
  }
  assert.throws(() =>
    issueTransition({ ...issueEvent, url: 'https://other.test/issue/GYM-123' }, scope)
  )
  assert.throws(() =>
    issueTransition({ ...issueEvent, url: 'https://linear.app/gympt/issue/GYM-124' }, scope)
  )
  assert.equal(issueTransition({ ...issueEvent, webhookTimestamp: now + 1 }, scope).key, issue.key)
  const laterMove = {
    ...issueEvent,
    data: { ...issueEvent.data, updatedAt: '2026-12-03T14:10:00Z' },
  }
  assert.notEqual(issueTransition(laterMove, scope).key, issue.key)
  assert.deepEqual(Object.keys(issue), [
    'key',
    'issueId',
    'assigneeId',
    'identifier',
    'title',
    'url',
  ])
})

test('assigning an In Progress issue works even if its previous assignee was empty', () => {
  assert.ok(issue, 'moving an already assigned issue queues it')
  for (const updatedFrom of [
    { assigneeId: null },
    { assigneeId: id(12) },
    { stateId: id(5), assigneeId: null },
  ]) {
    assert.deepEqual(issueTransition({ ...issueEvent, updatedFrom }, scope), issue)
  }
})

test('webhook verifies raw bytes, bounds request size and saves before returning 200', async (t) => {
  const jobs = []
  const comments = []
  let fail = false
  const secret = 'test-secret'
  const server = createServer(
    webhookHandler({
      secret,
      scope,
      now: () => now,
      enqueue: (job) => {
        if (fail) throw new Error('unavailable')
        jobs.push(job)
      },
      enqueueComment: (comment) => comments.push(comment),
    })
  )
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready))
  t.after(() => new Promise((done) => server.close(done)))
  const origin = `http://127.0.0.1:${server.address().port}`
  const target = origin + WEBHOOK_PATH
  const sign = (body) => createHmac('sha256', secret).update(body).digest('hex')
  const post = (body, signature = sign(body)) =>
    fetch(target, {
      method: 'POST',
      headers: { 'linear-signature': signature },
      body,
    })
  const raw = JSON.stringify(issueEvent, null, 2)
  assert.equal((await fetch(target)).status, 405)
  assert.equal((await fetch(origin + '/')).status, 404)
  assert.equal((await post(raw, sign(JSON.stringify(issueEvent)))).status, 401)
  assert.equal((await post(raw, 'short')).status, 401)
  assert.equal(
    (await post(JSON.stringify({ ...issueEvent, webhookTimestamp: now - 60_001 }))).status,
    401
  )
  assert.equal(
    (await post(JSON.stringify({ ...issueEvent, webhookTimestamp: now + 60_001 }))).status,
    401
  )
  assert.equal((await post('x')).status, 400)
  assert.equal((await post('x'.repeat(1024 * 1024 + 1))).status, 413)
  assert.equal((await post(JSON.stringify({ ...issueEvent, type: 'Comment' }))).status, 200)
  assert.equal(jobs.length, 0)
  assert.equal((await post(raw)).status, 200)
  assert.deepEqual(jobs, [issue])
  const comment = JSON.stringify({
    ...issueEvent,
    type: 'Comment',
    action: 'create',
    data: { id: id(20), issueId: issue.issueId, userId: scope.actorId },
  })
  assert.equal((await post(comment, sign(raw))).status, 401)
  assert.deepEqual(comments, [])
  assert.equal((await post(comment)).status, 200)
  assert.deepEqual(comments, [{ id: id(20), issueId: issue.issueId }])
  fail = true
  assert.equal((await post(raw)).status, 503)
})

test('queue keeps its place after restart and deduplicates the same move', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'factoryspan-test-'))
  const path = join(dir, 'queue.sqlite')
  let queue = openQueue(path)
  try {
    assert.equal(queue.enqueue(issue, now), true)
    assert.equal(queue.enqueue(issue, now + 2000), false)
    assert.equal(queue.next(now).stage, 'queued')
    queue.save(issue.key, { stage: 'intake', due: now + 1000, intakeStarted: now, attempts: 3 })
    queue.close()
    queue = openQueue(path)
    assert.equal(queue.next(now), null)
    assert.deepEqual(queue.next(now + 1000), {
      issue,
      stage: 'intake',
      intakeStarted: now,
      attempts: 3,
    })
    const checked = { ...issue, checkedApprovalId: 'msg_checked' }
    queue.save(issue.key, { stage: 'await_approval', due: now + 1000, issue: checked })
    assert.deepEqual(queue.next(now + 1000).issue, checked)
    queue.save(issue.key, { stage: 'ANSWERED', due: now + 1000 })
    assert.equal(queue.next(now + 1000), null)
    assert.equal(queue.enqueue(issue, now + 2000), false)
  } finally {
    queue.close()
    await rm(dir, { recursive: true })
  }
})

test('worktrees start from committed files and are reused after a retry', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'factoryspan-test-'))
  t.after(() => rm(dir, { recursive: true }))
  const repo = join(dir, 'repo')
  const worktrees = join(dir, 'worktrees')
  await mkdir(repo)
  await mkdir(worktrees)
  const git = (...args) =>
    execFileSync('git', ['-C', repo, '-c', 'core.hooksPath=/dev/null', ...args], {
      env: { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1' },
      stdio: 'pipe',
    })
  git('init', '--quiet')
  await writeFile(join(repo, 'sample.txt'), 'committed')
  git('add', 'sample.txt')
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Test')
  await writeFile(join(repo, 'sample.txt'), 'uncommitted')

  const worktree = makeWorktree({ repo, worktrees })
  const path = await worktree(issue)
  assert.equal(await readFile(join(path, 'sample.txt'), 'utf8'), 'committed')
  assert.equal(await worktree(issue), path)
  assert.equal(await readFile(join(repo, 'sample.txt'), 'utf8'), 'uncommitted')
})

function transcript(result, extra = {}) {
  return [
    { type: 'user', id: ids.intakeId },
    {
      type: 'assistant',
      agent: 'linear-intake',
      finish: 'tool-calls',
      content: [
        {
          type: 'tool',
          name: 'linear-agent_get_issue',
          state: { status: 'completed', input: { id: issue.issueId } },
        },
        {
          type: 'tool',
          name: 'linear-agent_list_comments',
          state: { status: 'completed', input: { issueId: issue.issueId } },
        },
      ],
    },
    {
      type: 'assistant',
      agent: 'linear-intake',
      finish: 'stop',
      content: [{ type: 'text', text: `Assessment\nLINEAR_BRIDGE_ROUTE: ${result}` }],
      ...extra,
    },
    { type: 'idle', outcome: 'succeeded' },
  ]
}

test('only the completed intake turn can authorize an automatic route', () => {
  assert.equal(intakeRoute(transcript('AUTO_SIMPLE'), ids.intakeId, issue), 'AUTO_SIMPLE')
  assert.equal(intakeRoute(transcript('AUTO_BUG'), ids.intakeId, issue), 'AUTO_BUG')
  assert.equal(intakeRoute(transcript('PLAN'), ids.intakeId, issue), 'PLAN')
  assert.equal(
    intakeRoute(
      [...transcript('PLAN'), { type: 'user', id: 'msg_early_reply' }],
      ids.intakeId,
      issue
    ),
    'PLAN'
  )
  assert.equal(intakeRoute(transcript('AUTO_BUG').slice(0, 2), ids.intakeId, issue), null)
  assert.equal(
    intakeRoute(transcript('AUTO_BUG', { agent: 'build' }), ids.intakeId, issue),
    'manual'
  )
  assert.equal(
    intakeRoute(transcript('AUTO_BUG', { finish: 'tool-calls' }), ids.intakeId, issue),
    'manual'
  )
  assert.equal(
    intakeRoute(transcript('AUTO_BUG\nLINEAR_BRIDGE_ROUTE: PLAN'), ids.intakeId, issue),
    'manual'
  )
  assert.equal(
    intakeRoute(
      [...transcript('AUTO_BUG'), { type: 'user', id: 'msg_other' }],
      ids.intakeId,
      issue
    ),
    'manual'
  )
  assert.equal(
    intakeRoute(
      transcript('AUTO_BUG').filter((_, index) => index !== 1),
      ids.intakeId,
      issue
    ),
    'manual'
  )
})

test('first stage attaches the issue and starts intake with retry-safe IDs', async () => {
  const calls = []
  let session = null
  const directory = '/worktrees/gym'
  const api = async (path, options) => {
    calls.push([path, options])
    if (path === sessionPath) return session
    if (path.startsWith('/api/agent/'))
      return { data: { id: path.split('/').at(-1).split('?')[0] } }
    if (path.startsWith('/api/mcp?'))
      return {
        data: [{ name: 'linear-agent', status: { status: 'connected' } }],
      }
    if (path === '/api/session') return (session = { data: options.body })
    assert.equal(path, `${sessionPath}/prompt`)
    assert.equal(options.body.id, ids.intakeId)
    assert.ok(options.body.text.includes(`assigneeId is ${scope.assigneeId}`))
  }
  const job = { issue, stage: 'queued' }
  const dependencies = { api, worktree: async () => directory }
  assert.equal((await advance(job, dependencies, now)).stage, 'intake')
  assert.equal((await advance(job, dependencies, now + 1)).stage, 'intake')
  assert.equal(calls.filter(([path]) => path === '/api/session').length, 1)
  assert.equal(session.data.title, '[GYM-123]: Fix a training timer')
  assert.equal(session.data.agent, 'linear-intake')
  assert.deepEqual(session.data.model, { providerID: 'openai', id: 'gpt-6.2-sol', variant: 'high' })
  assert.equal(session.data.metadata.openchamber.linked_issues[0].url, issue.url)
})

test('intake does not start if OpenCode returns the fallback model', async () => {
  const directory = '/worktrees/gym'
  const api = async (path) => {
    assert.equal(path, sessionPath, 'Do not prompt a session on the wrong model')
    return {
      data: {
        id: ids.sessionId,
        agent: 'linear-intake',
        location: { directory },
        metadata: { linear_bridge: { key: issue.key } },
        model: { providerID: 'openai', id: 'gpt-6.1-sol' },
      },
    }
  }
  await assert.rejects(
    advance({ issue, stage: 'prepare' }, { api, worktree: async () => directory }, now),
    /OpenCode did not select gpt-6\.2-sol/
  )
})

test('the plan-ready notice offers both reply channels when Linear approval is enabled', async () => {
  const notices = []
  const api = async () => ({ data: transcript('PLAN') })
  const handoff = { notify: async (...args) => notices.push(args) }
  const job = { issue, stage: 'intake' }
  const result = await advance(job, { api, handoff, commentApproval: true }, now)
  assert.equal(result.stage, 'await_approval')
  assert.match(notices[0][3], /reply in OpenChamber or in a new comment here/i)
})

function sessionApprovalFixture() {
  const reply = {
    type: 'user',
    id: 'msg_reply',
    text: 'Looks good, go ahead.',
    time: { created: now },
  }
  const messages = transcript('PLAN')
  messages.at(-1).time = { created: now - 1000 }
  messages.push(reply)
  const state = { messages, classification: 'YES', busy: false, archived: false, inbox: [] }
  const posts = []
  const classified = []
  const api = async (path, options) => {
    if (path.includes('/message?')) return { data: state.messages.toReversed() }
    if (path === '/api/session/active') return { data: state.busy ? { [ids.sessionId]: {} } : {} }
    if (path === `${sessionPath}/inbox`) return { data: state.inbox }
    if (path === sessionPath)
      return {
        data: {
          id: ids.sessionId,
          agent: 'linear-intake',
          metadata: { linear_bridge: { key: issue.key } },
          time: { archived: state.archived },
        },
      }
    if (path === '/api/experimental/generate/text') {
      classified.push(options.body.prompt)
      return { data: { text: state.classification } }
    }
    assert.equal(options?.method, 'POST')
    posts.push([path, options.body])
  }
  const run = (currentIssue = issue, handoff = {}) =>
    advance({ issue: currentIssue, stage: 'await_approval' }, { api, handoff }, now)
  return { state, reply, posts, classified, run }
}

test('a natural-language OpenChamber reply switches agents and starts the same session once', async () => {
  const { run, state, classified, posts } = sessionApprovalFixture()
  assert.equal((await run()).stage, 'review')
  assert.match(classified[0], /Looks good, go ahead/)
  assert.deepEqual(posts[0], [`${sessionPath}/agent`, { agent: 'linear-implement' }])
  assert.equal(posts[1][0], `${sessionPath}/prompt`)
  assert.equal(posts[1][1].id, ids.implementId)
  assert.match(posts[1][1].text, /the user approved the plan in this OpenChamber session/)
  state.messages.push({ type: 'user', id: ids.implementId })
  assert.equal((await run()).stage, 'review')
  assert.equal(posts.length, 2)
})

test('OpenChamber waits for a completed plan and idle session and remembers non-approvals', async () => {
  const { run, state, reply, posts, classified } = sessionApprovalFixture()
  state.busy = true
  assert.equal((await run()).stage, 'await_approval')
  state.busy = false
  state.inbox = [{ type: 'user' }]
  assert.equal((await run()).stage, 'await_approval')
  state.inbox = []
  reply.time.created = now - 2000
  assert.equal((await run()).stage, 'await_approval')
  assert.deepEqual(classified, [])
  reply.time.created = now
  reply.text = 'Can you change the plan first?'
  state.classification = 'NO'
  const result = await run()
  assert.equal(result.stage, 'await_approval')
  assert.equal(result.issue.checkedApprovalId, reply.id)
  await run(result.issue)
  assert.equal(classified.length, 1)
  assert.deepEqual(posts, [])
})

test('plan and questions never switch the agent; simple work and bugs do', async () => {
  const calls = []
  let route = 'PLAN'
  let agent = 'linear-intake'
  const api = async (path, options) => {
    calls.push([path, options])
    if (path.includes('/message?')) return { data: transcript(route) }
    if (path === sessionPath) return { data: { agent } }
    if (path.endsWith('/agent')) agent = options.body.agent
  }
  for (route of ['PLAN', 'ANSWERED', 'NEEDS_INPUT']) {
    assert.equal(
      (await advance({ issue, stage: 'intake' }, { api })).stage,
      route === 'PLAN' ? 'await_approval' : route
    )
  }
  assert.equal(
    calls.every(([path]) => path.includes('/message?')),
    true
  )
  for (route of ['AUTO_SIMPLE', 'AUTO_BUG']) {
    calls.length = 0
    agent = 'linear-intake'
    assert.equal((await advance({ issue, stage: 'intake' }, { api })).stage, 'switch')
    assert.equal((await advance({ issue, stage: 'switch' }, { api })).stage, 'implement')
    assert.equal(agent, 'linear-implement')
    assert.equal(
      (await advance({ issue, stage: 'implement' }, { api })).stage,
      'implementation_started'
    )
    assert.equal(calls.at(-1)[1].body.id, ids.implementId)
    assert.ok(calls.at(-1)[1].body.text.includes(`assigneeId is ${scope.assigneeId}`))
  }
})
