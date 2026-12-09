import assert from 'node:assert/strict'
import { test } from 'node:test'
import { previewRun, registeredWorktree } from './cleanup-preview.mjs'

const key = 'a'.repeat(32)
const sha = 'b'.repeat(40)
const directory = `/worktrees/${key}`
const branch = `linear/ops2-123-${key}`
const id = `ses_${key}`
const githubRepo = 'example/project'
const prUrl = `https://github.com/${githubRepo}/pull/42`
const issue = { key, identifier: 'OPS2-123', url: 'https://linear.app/example/issue/OPS2-123/test' }
const row = { key, issue, stage: 'draft_opened' }

function fixture() {
  const dependencies = {
    githubRepo,
    worktrees: '/worktrees',
    pathOnDisk: async (path) => path,
  }
  const session = {
    id,
    location: { directory },
    metadata: {
      linear_bridge: { key },
      openchamber: {
        linked_issues: [
          { kind: 'linear', url: issue.url },
          { kind: 'pull', url: prUrl },
        ],
      },
    },
  }
  const pr = {
    number: 42,
    merged: true,
    base: { ref: 'main', repo: { full_name: githubRepo } },
    head: { ref: branch, sha, repo: { full_name: githubRepo } },
  }
  const state = {
    session,
    pr,
    active: {},
    inbox: [],
    sessions: [session],
    status: '',
    localSha: sha,
  }
  dependencies.api = async (path, options) => {
    assert.equal(options?.method ?? 'GET', 'GET')
    if (path === '/api/session/active') return { data: state.active }
    if (path.endsWith('/inbox')) return { data: state.inbox }
    if (path.startsWith('/api/session?directory=')) return { data: state.sessions, cursor: {} }
    assert.equal(path, `/api/session/${id}`)
    return { data: state.session }
  }
  dependencies.getPr = async (number) => {
    assert.equal(number, '42')
    return state.pr
  }
  dependencies.git = async (...args) => {
    if (args[0] === 'worktree') {
      assert.deepEqual(args, ['worktree', 'list', '--porcelain', '-z'])
      return [
        `worktree ${directory}`,
        `HEAD ${state.localSha}`,
        `branch refs/heads/${branch}`,
        '',
        '',
      ].join('\0')
    }
    assert.deepEqual(args.slice(0, 3), ['-C', directory, 'status'])
    assert.ok(args.includes('--ignored=matching'))
    return state.status
  }
  return { state, dependencies }
}

test('previews only the registered run with the merged PR commit and clean worktree', async () => {
  const { state, dependencies } = fixture()
  const result = await previewRun(row, dependencies)
  assert.equal(result.result, 'would-clean')
  assert.deepEqual(result.actions, ['archive session', 'remove worktree'])
  assert.equal(result.pr, prUrl)
  state.session.time = { archived: 123 }
  assert.deepEqual((await previewRun(row, dependencies)).actions, ['remove worktree'])
})

test('skips question runs without querying OpenCode or GitHub', async () => {
  const result = await previewRun({ ...row, stage: 'ANSWERED' }, {})
  assert.equal(result.result, 'skip')
  assert.match(result.reason, /No published draft/)
})

test('skips unrelated PRs and worktrees with local work or other sessions', async () => {
  for (const [change, reason] of [
    [
      ({ pr }) => {
        pr.merged = false
      },
      /merged into main/,
    ],
    [
      ({ pr }) => {
        pr.head.ref = 'linear/factory-draft-pr-handoff'
      },
      /merged into main/,
    ],
    [
      ({ pr }) => {
        pr.head.repo.full_name = 'someone/project'
      },
      /merged into main/,
    ],
    [
      (state) => {
        state.active = { [id]: { type: 'running' } }
      },
      /active/,
    ],
    [
      (state) => {
        state.inbox = [{ type: 'user' }]
      },
      /pending input/,
    ],
    [
      (state) => {
        state.sessions = [state.session, { id: 'ses_other' }]
      },
      /Other sessions/,
    ],
    [
      (state) => {
        state.localSha = 'c'.repeat(40)
      },
      /last commit/,
    ],
    [
      (state) => {
        state.status = ' M README.md\n'
      },
      /changed, untracked, or ignored/,
    ],
    [
      (state) => {
        state.status = '?? notes.txt\n'
      },
      /changed, untracked, or ignored/,
    ],
    [
      (state) => {
        state.status = '!! test-results/\n'
      },
      /changed, untracked, or ignored/,
    ],
  ]) {
    const { state, dependencies } = fixture()
    change(state)
    const result = await previewRun(row, dependencies)
    assert.equal(result.result, 'skip')
    assert.match(result.reason, reason)
  }
})

test('reads the exact registered worktree and recognizes locked entries', () => {
  const entry = [
    `worktree ${directory}`,
    `HEAD ${sha}`,
    `branch refs/heads/${branch}`,
    'locked keep',
    '',
    '',
  ].join('\0')
  assert.equal(registeredWorktree(entry, `${directory}-other`), null)
  assert.deepEqual(registeredWorktree(entry, directory), {
    head: sha,
    branch: `refs/heads/${branch}`,
    locked: true,
  })
})
