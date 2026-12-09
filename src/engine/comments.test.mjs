import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceComment } from './comments.mjs'
import { makeHandoff, reviewResult } from './handoff.mjs'
import { intakeRoute, openQueue, sessionIds } from './jobs.mjs'
import { commentCreated } from './webhook.mjs'

const id = '80000000-0000-4000-8000-010000000003'
const issueId = '80000000-0000-4000-8000-010000000004'
const scope = {
  actorId: '80000000-0000-4000-8000-010000000001',
  assigneeId: '80000000-0000-4000-8000-010000000002',
  organizationId: 'org',
  operatorEmail: 'owner@example.test',
  statusId: 'started',
  teamId: 'team',
}
const issue = { key: 'a'.repeat(32), issueId, identifier: 'GYM-109' }
const original = sessionIds(issue.key)
const nextIds = sessionIds(issue.key, id)
const path = `/api/session/${original.sessionId}`
const mentionUrl = 'https://linear.app/example/profiles/factory-agent'
const mention = `[@factory-agent](${mentionUrl})`
const createdAt = '2026-12-06T08:33:20.682Z'
const readyPlan = [
  { type: 'idle', outcome: 'succeeded', time: { created: Date.parse(createdAt) - 1000 } },
  {
    type: 'assistant',
    agent: 'linear-intake',
    finish: 'stop',
    content: [{ type: 'text', text: 'A plan\nLINEAR_BRIDGE_ROUTE: PLAN' }],
  },
  { type: 'user', id: original.intakeId },
]

test('only accepts a new issue comment from the configured human account', () => {
  const event = {
    type: 'Comment',
    action: 'create',
    organizationId: scope.organizationId,
    actor: { type: 'user', id: scope.actorId },
    data: { id, issueId, userId: scope.actorId, body: 'Do not store the body' },
  }
  assert.deepEqual(commentCreated(event, scope), { id, issueId })
  for (const override of [
    { action: 'update' },
    { organizationId: 'other' },
    { actor: { type: 'user', id: scope.assigneeId } },
    { actor: { type: 'integration', id: scope.actorId } },
    { data: { ...event.data, userId: scope.assigneeId } },
    { data: { ...event.data, issueId: undefined } },
  ])
    assert.equal(commentCreated({ ...event, ...override }, scope), null)
})

test('queues one follow-up for the newest run and keeps it pending until that run stops', () => {
  const queue = openQueue(':memory:')
  try {
    assert.equal(queue.enqueueComment({ id, issueId }, 10), false)
    queue.enqueue(issue, 10)
    const newest = { ...issue, key: 'b'.repeat(32) }
    queue.enqueue(newest, 11)
    assert.equal(queue.enqueueComment({ id, issueId }, 12), true)
    assert.equal(queue.enqueueComment({ id, issueId }, 12), false)
    assert.equal(queue.nextComment(12), null)
    queue.save(newest.key, { stage: 'review_blocked', due: 12 })
    const pending = queue.nextComment(12)
    assert.equal(pending.issue.key, newest.key)
    assert.equal(pending.latest, 1)
    assert.equal(pending.expectedPlan, null)
    queue.deferComment(id, 14)
    assert.equal(queue.nextComment(13), null)
    const retried = { ...newest, followup: { id, planOnly: false } }
    queue.finishComment(queue.nextComment(14).id, { stage: 'review', issue: retried }, 14)
    queue.save(issue.key, { stage: 'ANSWERED', due: 14 })
    assert.deepEqual(queue.next(14).issue, retried)
    assert.equal(queue.nextComment(14), null)
    assert.equal(queue.enqueueComment({ id, issueId }, 15), false)
    queue.save(newest.key, { stage: 'await_approval', due: 15 })
    const approval = '80000000-0000-4000-8000-010000000005'
    assert.equal(queue.enqueueComment({ id: approval, issueId }, 15), true)
    assert.equal(queue.nextComment(15).expectedPlan, id)
  } finally {
    queue.close()
  }
})

function fixture() {
  const requests = []
  const starts = []
  const classifications = []
  const state = {
    body: `${mention} The carryover appears after the end date.`,
    createdAt,
    editedAt: null,
    messages: [{ type: 'user', id: original.implementId }],
    agent: 'linear-implement',
    active: {},
    inbox: [],
    archived: null,
    failStart: false,
    classification: 'NO',
  }
  const api = async (target, options) => {
    if (target === '/api/experimental/generate/text') {
      assert.equal(options.method, 'POST')
      classifications.push(options.body.prompt)
      return { data: { text: state.classification } }
    }
    if (options?.method === 'POST') {
      assert.equal(starts.at(-1)?.followup?.id, id, 'Acknowledge in Linear before resuming')
      requests.push({ target, body: options.body })
      return {}
    }
    if (target === path)
      return {
        data: {
          id: original.sessionId,
          agent: state.agent,
          metadata: { linear_bridge: { key: issue.key } },
          location: { directory: `/worktrees/${issue.key}` },
          time: { archived: state.archived },
        },
      }
    if (target.startsWith(`${path}/message`)) return { data: state.messages }
    if (target === `${path}/inbox`) return { data: state.inbox }
    if (target === '/api/session/active') return { data: state.active }
    assert.fail(`Unexpected OpenCode request: ${target}`)
  }
  const handoff = {
    readComment: async () => ({
      body: state.body,
      createdAt: state.createdAt,
      editedAt: state.editedAt,
      mentionUrl,
    }),
    started: async (startedIssue, sessionId) => {
      if (state.failStart) throw new Error('Linear unavailable')
      assert.equal(sessionId, original.sessionId)
      starts.push(startedIssue)
    },
  }
  const run = (stage = 'review_blocked', expectedPlan = issue.key) =>
    advanceComment({ id, issue, stage, expectedPlan }, { api, handoff, worktrees: '/worktrees' })
  return { state, run, requests, starts, classifications }
}

test('resumes a blocked automatic run in the same session and reuses the prompt on a delivery retry', async () => {
  const { run, requests, state, starts } = fixture()
  const result = await run()
  assert.equal(result.stage, 'review')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].target, `${path}/prompt`)
  assert.equal(requests[0].body.id, nextIds.implementId)
  assert.match(requests[0].body.text, /carryover appears after the end date/)
  assert.match(requests[0].body.text, /synthetic local data/)
  state.messages.unshift({ type: 'user', id: nextIds.implementId })
  assert.deepEqual(await run(), result)
  assert.equal(requests.length, 1)
  assert.equal(starts.length, 1)
  const transcript = [
    { type: 'user', id: nextIds.implementId },
    {
      type: 'assistant',
      agent: 'linear-implement',
      finish: 'stop',
      content: [{ type: 'text', text: 'LINEAR_BRIDGE_RESULT: VERIFIED' }],
    },
    { type: 'idle', outcome: 'succeeded' },
  ]
  assert.equal(reviewResult(transcript, nextIds.implementId), 'verified')
  assert.equal(reviewResult(transcript, original.implementId), null)
})

test('accepts the exact plain Linear handle at the start of a comment', async () => {
  const { run, requests, state } = fixture()
  for (const body of [
    '@factory-agent-other try again',
    '`@factory-agent` try again',
    'I told @factory-agent to try again.',
  ]) {
    state.body = body
    assert.equal(await run(), null)
  }
  assert.deepEqual(requests, [])
  state.body = '@factory-agent try again'
  assert.equal((await run()).stage, 'review')
  assert.equal(requests[0].body.id, nextIds.implementId)
  assert.match(requests[0].body.text, /"try again"$/)
})

test('waits for active sessions and ignores ordinary comments, archived sessions and published drafts', async () => {
  const { run, requests, state, starts } = fixture()
  state.active = { [original.sessionId]: {} }
  assert.deepEqual(await run(), { wait: true })
  state.active = {}
  state.inbox = [{ type: 'user' }]
  assert.deepEqual(await run(), { wait: true })
  state.inbox = []
  assert.equal(await run('draft_opened'), null)
  state.archived = 123
  assert.equal(await run(), null)
  state.archived = null
  state.body = 'Extra details without a mention.'
  assert.equal(await run(), null)
  assert.deepEqual(requests, [])
  assert.deepEqual(starts, [])
})

test('does not start a follow-up turn until Linear confirms the acknowledgement', async () => {
  const { run, requests, state } = fixture()
  state.failStart = true
  await assert.rejects(run(), /Linear unavailable/)
  assert.deepEqual(requests, [])
  state.failStart = false
  assert.equal((await run()).stage, 'review')
})

test('a plan needs explicit approval tied to the latest intake turn', async () => {
  const { run, requests, state } = fixture()
  state.agent = 'linear-intake'
  state.messages = readyPlan
  state.body = `${mention} More details; do not approve plan yet.`
  assert.equal((await run('await_approval')).stage, 'intake')
  assert.equal(requests[0].body.id, nextIds.intakeId)
  assert.match(requests[0].body.text, /Do not route automatically/)
  state.body = `${mention} approve plan`
  state.classification = 'YES'
  state.messages = [{ type: 'user', id: 'msg_other' }]
  assert.equal(await run('await_approval'), null)
  state.messages = readyPlan
  assert.equal(await run('ANSWERED'), null)
  assert.equal(await run('await_approval', null), null)
  const approved = await run('await_approval')
  assert.equal(approved.stage, 'review')
  assert.equal(approved.issue.followup.planOnly, true)
  assert.deepEqual(requests[1], { target: `${path}/agent`, body: { agent: 'linear-implement' } })
  assert.match(requests[2].body.text, /explicitly approved the current plan/)
})

test('starts the current plan from a clear approval comment without requiring a mention', async () => {
  for (const body of [
    'Start implementation',
    'Start implementing.',
    'It’s good to start implementing!',
    '@factory-agent start implementation',
    `${mention} starte implementation`,
    'Looks good, go ahead and build it.',
  ]) {
    const { run, requests, state, classifications } = fixture()
    state.agent = 'linear-intake'
    state.messages = readyPlan
    state.body = body
    state.classification = 'YES'
    assert.equal((await run('await_approval')).stage, 'review')
    assert.equal(classifications.length, 1)
    assert.ok(
      classifications[0].endsWith(
        `Reply as JSON: ${JSON.stringify(body.replace(mention, '').replace('@factory-agent', '').trim())}`
      )
    )
    assert.deepEqual(requests[0].body, { agent: 'linear-implement' })
    assert.equal(requests[1].body.id, nextIds.implementId)
    assert.doesNotMatch(requests[1].body.text, /Linear comment /)
  }
})

test('ignores ambiguous, stale, or edited approvals', async () => {
  const { run, requests, state } = fixture()
  state.agent = 'linear-intake'
  state.messages = readyPlan
  for (const body of [
    'Do not start implementation.',
    '> Start implementation',
    'Start implementation\nAlso deploy.',
  ]) {
    state.body = body
    assert.equal(await run('await_approval'), null)
  }
  state.body = 'Start implementation'
  state.classification = 'YES'
  state.createdAt = '2026-12-06T08:33:00.000Z'
  assert.equal(await run('await_approval'), null)
  state.createdAt = createdAt
  state.editedAt = '2026-12-06T08:33:30.000Z'
  assert.equal(await run('await_approval'), null)
  assert.deepEqual(requests, [])
})

test('a fresh Linear comment can approve a plan revised in OpenChamber', async () => {
  const { run, requests, state } = fixture()
  state.agent = 'linear-intake'
  state.messages = [
    ...readyPlan.slice(0, -1),
    { type: 'user', id: 'msg_revise_plan' },
    ...readyPlan,
  ]
  state.body = 'Yes, please go ahead.'
  state.classification = 'YES'
  assert.equal((await run('await_approval')).stage, 'review')
  assert.equal(requests[1].body.id, nextIds.implementId)
})

test('does not start a turn when the classifier returns anything other than a valid label', async () => {
  const { run, requests, starts, state } = fixture()
  state.agent = 'linear-intake'
  state.messages = readyPlan
  state.body = `${mention} starte implementation`
  state.classification = 'YES\nNO'
  await assert.rejects(run('await_approval'), /invalid approval classification/)
  assert.deepEqual(requests, [])
  assert.deepEqual(starts, [])
})

test('re-intake can read the latest context but cannot bypass an existing plan gate', () => {
  const messages = [
    { type: 'user', id: original.intakeId },
    { type: 'user', id: nextIds.intakeId },
    {
      type: 'assistant',
      agent: 'linear-intake',
      finish: 'stop',
      content: [
        {
          type: 'tool',
          name: 'linear-agent_get_issue',
          state: { status: 'completed', input: { id: issueId } },
        },
        {
          type: 'tool',
          name: 'linear-agent_list_comments',
          state: { status: 'completed', input: { issueId } },
        },
        { type: 'text', text: 'LINEAR_BRIDGE_ROUTE: AUTO_BUG' },
      ],
    },
    { type: 'idle', outcome: 'succeeded' },
  ]
  const followup = (planOnly) => ({ ...issue, followup: { id, planOnly } })
  assert.equal(intakeRoute(messages, nextIds.intakeId, followup(false)), 'AUTO_BUG')
  assert.equal(intakeRoute(messages, nextIds.intakeId, followup(true)), 'manual')
})

test('rechecks the author email, issue scope and comment identity before using the body', async () => {
  const currentIssue = {
    id: issueId,
    state: { id: scope.statusId },
    team: { id: scope.teamId },
    assignee: { id: scope.assigneeId },
  }
  const data = {
    viewer: { id: scope.assigneeId, url: mentionUrl },
    user: { id: scope.actorId, email: scope.operatorEmail },
    comments: {
      nodes: [
        {
          id,
          body: mention,
          createdAt,
          editedAt: null,
          user: { id: scope.actorId },
          issue: currentIssue,
        },
      ],
    },
  }
  const handoff = makeHandoff({
    githubRepo: 'example/gympt',
    sessionOrigin: 'https://openchamber.example.test',
    scope,
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.linear.app/graphql')
      assert.deepEqual(JSON.parse(options.body).variables, { actor: scope.actorId, id })
      return new Response(JSON.stringify({ data }))
    },
  })
  assert.deepEqual(await handoff.readComment(issue, id), {
    body: mention,
    createdAt,
    editedAt: null,
    mentionUrl,
  })
  data.user.email = 'another@example.test'
  assert.equal(await handoff.readComment(issue, id), null)
  data.user.email = scope.operatorEmail
  currentIssue.state.id = 'done'
  assert.equal(await handoff.readComment(issue, id), null)
  currentIssue.state.id = scope.statusId
  data.comments.nodes[0].user.id = scope.assigneeId
  assert.equal(await handoff.readComment(issue, id), null)
})
