import assert from 'node:assert/strict'
import { test } from 'node:test'
import { branchOf, followReview, makeHandoff, reviewResult } from './handoff.mjs'
import { advance, sessionIds } from './jobs.mjs'

const key = 'f'.repeat(32)
const issue = {
  key,
  issueId: '00000000-0000-4000-8000-000000000001',
  identifier: 'GYM-123',
  title: 'Fix training timer',
  url: 'https://linear.app/gympt/issue/GYM-123/fix-training-timer',
}
const ids = sessionIds(key)
const head = branchOf(issue)
const baseSha = 'a'.repeat(40)
const reviewSha = 'b'.repeat(40)
const pr = 'https://github.com/example/gympt/pull/42'
const scope = { assigneeId: 'agent', statusId: 'started', teamId: 'team' }
const session = {
  location: { directory: `/worktrees/${issue.key}` },
  metadata: {
    linear_bridge: { key },
    openchamber: { linked_issues: [{ url: issue.url }] },
  },
}
const transcript = (outcome = 'succeeded', text = 'LINEAR_BRIDGE_RESULT: VERIFIED') => [
  { type: 'user', id: ids.implementId, text: 'Start implementation' },
  {
    type: 'assistant',
    agent: 'linear-implement',
    finish: 'stop',
    content: [{ type: 'text', text }],
  },
  { type: 'idle', outcome },
]

test('only a completed and verified turn clears publication', () => {
  assert.equal(reviewResult(transcript(), ids.implementId), 'verified')
  assert.equal(reviewResult(transcript('failed'), ids.implementId), 'blocked')
  assert.equal(reviewResult(transcript('succeeded', 'Looks good'), ids.implementId), 'blocked')
  assert.equal(reviewResult(transcript().slice(0, 2), ids.implementId), null)
  assert.equal(
    reviewResult([{ type: 'user', id: 'msg_approval', text: 'Go ahead' }], ids.implementId),
    null
  )
  assert.equal(
    reviewResult([...transcript(), { type: 'user', id: 'msg_unrelated' }], ids.implementId),
    'blocked'
  )
})

test('the bridge posts Started before it creates a worktree or prompts the agent', async () => {
  const { handoff, posted, openCode } = fixture()
  const worktree = async () => assert.fail('Started must come before worktree setup')
  const api = async () => assert.fail('Started must come before the first agent prompt')
  const next = await advance({ issue, stage: 'queued' }, { api, worktree, handoff })
  assert.equal(next.stage, 'prepare')
  await advance({ issue, stage: 'queued' }, { api, worktree, handoff })
  assert.equal(
    (await advance({ issue, stage: 'announce' }, { api, worktree, handoff })).stage,
    'intake'
  )
  assert.equal(posted.length, 1)
  assert.match(posted[0].body, /^Started:/)
  assert.ok(posted[0].body.includes(`?session=${ids.sessionId}`))
  assert.deepEqual(openCode, [])
  const followup = { ...issue, followup: { id: 'test-followup' } }
  await handoff.started(followup, ids.sessionId)
  await handoff.started(followup, ids.sessionId)
  assert.equal(posted.length, 2)
  assert.match(posted[1].body, /^Started: the factory accepted your follow-up/)
})

test('posts one checkpoint if automatic work is still running and posts the draft when verified', async () => {
  const calls = []
  const handoff = {
    notify: async (...args) => calls.push(args),
    publish: async () => ({ pr }),
  }
  const job = { issue, stage: 'review', intakeStarted: 1000 }
  const checkpoint = job.intakeStarted + 2 * 60 * 60_000
  let messages = transcript().slice(0, 1)
  const api = async (path) => ({
    data: path.includes('/message?') ? messages.toReversed() : session,
  })
  assert.equal((await followReview(job, { api, handoff, ids }, checkpoint - 1)).stage, 'review')
  assert.equal((await followReview(job, { api, handoff, ids }, checkpoint)).stage, 'review_late')
  job.stage = 'review_late'
  assert.equal(
    (await followReview(job, { api, handoff, ids }, checkpoint + 1)).stage,
    'review_late'
  )
  messages = transcript()
  assert.equal(
    (await followReview(job, { api, handoff, ids }, checkpoint + 2)).stage,
    'draft_opened'
  )
  assert.deepEqual(
    calls.map((call) => call[2]),
    ['checkpoint', 'draft']
  )
  assert.equal(calls[1][4], pr)
})

function fixture({ unsafeFile, stale = false, wrongActor = false } = {}) {
  const pushes = []
  const posted = []
  const openCode = []
  const prs = []
  const linearComments = new Map()
  let committed = false
  const api = async (path, options) => {
    openCode.push({ path, options })
    return { data: session }
  }
  const fetcher = async (url, { body }) => {
    const path = new URL(url).pathname
    const parsed = body ? JSON.parse(body) : null
    const json = (content) => new Response(JSON.stringify(content))
    if (path === '/graphql') {
      const viewer = { id: wrongActor ? 'wrong' : scope.assigneeId }
      if (parsed.query.startsWith('query Current')) {
        return json({
          data: {
            viewer,
            issue: {
              id: issue.issueId,
              state: { id: stale ? 'done' : scope.statusId },
              assignee: { id: scope.assigneeId },
              team: { id: scope.teamId },
            },
          },
        })
      }
      if (parsed.query.startsWith('query Sent')) {
        const already = linearComments.get(parsed.variables.id)
        return json({ data: { viewer, comments: { nodes: already ? [already] : [] } } })
      }
      const comment = parsed.variables.input
      linearComments.set(comment.id, comment)
      posted.push(comment)
      return json({ data: { commentCreate: { success: true, comment } } })
    }
    if (path.endsWith('/refs/heads/main') || path.endsWith('/ref/heads/main')) {
      return json({ object: { sha: baseSha } })
    }
    assert.equal(path, '/repos/example/gympt/pulls')
    if (!parsed) return json(prs)
    prs.push({ number: 42, draft: true, state: 'open', request: parsed })
    return json(prs[0])
  }
  const gitExec = async (file, args) => {
    assert.equal(file, 'git')
    const output = (stdout) => ({ stdout })
    if (args.includes('branch')) return output(`${head}\n`)
    if (args.includes('rev-parse')) return output(committed ? reviewSha : baseSha)
    if (args.includes('ls-files')) return output(`${unsafeFile ?? 'src/timer.ts'}\0`)
    if (args.includes('--name-only')) return output('src/timer.ts\0')
    if (args.includes('commit')) committed = true
    if (args.includes('--get-url')) return output('https://github.com/example/gympt.git')
    if (args.includes('--get-regexp')) throw Object.assign(new Error('not found'), { code: 1 })
    if (args.includes('push')) pushes.push(args.slice(-2))
    return output('')
  }
  const handoff = makeHandoff({
    api,
    worktrees: '/worktrees',
    githubRepo: 'example/gympt',
    githubToken: 'test',
    linearKey: 'test',
    sessionOrigin: 'https://openchamber.example.test',
    scope,
    fetcher,
    gitExec,
  })
  return { handoff, openCode, posted, prs, pushes }
}

test('publishes one draft and adds the same PR link to Linear and OpenChamber', async () => {
  const { handoff, openCode, posted, prs, pushes } = fixture()
  assert.deepEqual(await handoff.publish(issue, session, ids.sessionId), { pr })
  assert.deepEqual(await handoff.publish(issue, session, ids.sessionId), { pr })
  assert.deepEqual(pushes, [
    ['https://github.com/example/gympt.git', `${reviewSha}:refs/heads/${head}`],
  ])
  assert.equal(prs[0].request.draft, true)
  assert.equal(prs[0].request.base, 'main')
  assert.match(prs[0].request.body, /Git diff check passed/)
  for (let count = 0; count < 2; count++) {
    await handoff.notify(issue, ids.sessionId, 'draft', `Review: ${pr}`, pr)
  }
  assert.equal(posted.length, 1)
  assert.equal(posted[0].issueId, issue.issueId)
  assert.ok(posted[0].body.includes(pr))
  assert.ok(posted[0].body.includes(`?session=${ids.sessionId}`))
  const notes = openCode.filter(({ path }) => path.endsWith('/synthetic'))
  assert.equal(notes.length, 2)
  assert.equal(notes[0].options.body.resume, false)
  assert.equal(notes[0].options.body.id, notes[1].options.body.id)
  const patch = openCode.find(({ options }) => options?.method === 'PATCH')
  assert.equal(patch.options.body.metadata.openchamber.linked_issues.at(-1).url, pr)
})

test('does not publish when the ticket moved, files are sensitive, or the Linear identity is wrong', async () => {
  for (const options of [{ stale: true }, { unsafeFile: '.github/workflows/deploy.yml' }]) {
    const { handoff, pushes } = fixture(options)
    assert.match(
      (await handoff.publish(issue, session, ids.sessionId)).blocked,
      /no longer|manual review/
    )
    assert.deepEqual(pushes, [])
  }
  const { handoff, pushes } = fixture({ wrongActor: true })
  await assert.rejects(handoff.publish(issue, session, ids.sessionId), /must belong/)
  assert.deepEqual(pushes, [])
})
