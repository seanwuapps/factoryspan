import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { once } from 'node:events'
import { access, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createServer as createPortProbe } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { openQueue } from '../src/engine/jobs.ts'

const exec = promisify(execFile)
const cli = fileURLToPath(new URL('../bin/spinningcogs.mjs', import.meta.url))
const legacyCli = fileURLToPath(new URL('../bin/factoryspan.mjs', import.meta.url))
const host = '127.0.0.1'

async function listen(server) {
  server.listen(0, host)
  await once(server, 'listening')
  return server.address().port
}

function close(server) {
  return new Promise((resolve) => server.close(resolve))
}

test('the standalone CLI and receiver read the same run list', { timeout: 15_000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'spinningcogs-standalone-'))
  const repo = join(root, 'target')
  const state = join(root, '.local/state/spinningcogs')
  const token = 'test-api-token-'.repeat(3)
  const secret = 'test-webhook-secret'
  const openCode = createServer((req, res) => {
    const authorization = `Basic ${Buffer.from('test:password').toString('base64')}`
    if (req.url !== '/api/info' || req.headers.authorization !== authorization) {
      return res.writeHead(401).end()
    }
    return res.writeHead(200).end(JSON.stringify({ version: '2.0.0' }))
  })
  let receiver
  t.after(async () => {
    if (receiver?.pid && receiver.exitCode === null && receiver.signalCode === null) {
      const exited = once(receiver, 'exit')
      receiver.kill()
      await exited
    }
    await close(openCode)
    await rm(root, { recursive: true, force: true })
  })
  await exec('git', ['init', '-q', repo])
  await exec('git', [
    '-C', repo, '-c', 'user.name=SpinningCogs', '-c', 'user.email=spinningcogs@example.test',
    '-c', 'core.hooksPath=/dev/null', 'commit', '-q', '--allow-empty', '-m', 'Initial commit',
  ])
  const openCodePort = await listen(openCode)
  const probe = createPortProbe()
  const port = await listen(probe)
  await close(probe)
  const env = {
    PATH: process.env.PATH,
    HOME: root,
    LINEAR_BRIDGE_PORT: String(port),
    LINEAR_BRIDGE_OPENCODE_URL: `http://${host}:${openCodePort}`,
    LINEAR_BRIDGE_OPENCODE_USERNAME: 'test',
    LINEAR_BRIDGE_OPENCODE_PASSWORD: 'password',
    LINEAR_WEBHOOK_SECRET: secret,
    LINEAR_ORGANIZATION_ID: '00000000-0000-4000-8000-000000000001',
    LINEAR_TEAM_ID: '00000000-0000-4000-8000-000000000002',
    LINEAR_ACTOR_ID: '00000000-0000-4000-8000-000000000003',
    LINEAR_ASSIGNEE_ID: '00000000-0000-4000-8000-000000000004',
    LINEAR_IN_PROGRESS_ID: '00000000-0000-4000-8000-000000000005',
  }
  const options = {
    cwd: root,
    env: {
      ...env,
      SPINNINGCOGS_REPO_DIR: repo,
      SPINNINGCOGS_API_TOKEN: token,
      FACTORYSPAN_REPO_DIR: 'unused',
      FACTORYSPAN_API_TOKEN: 'unused',
    },
  }
  const check = await exec(process.execPath, [cli, 'serve', '--check'], options)
  assert.match(check.stdout, /^SpinningCogs: target checkout and OpenCode authentication passed/)
  const legacyCheck = await exec(process.execPath, [legacyCli, 'serve', '--check'], {
    cwd: root,
    env: { ...env, FACTORYSPAN_REPO_DIR: repo, FACTORYSPAN_API_TOKEN: token },
  })
  assert.equal(legacyCheck.stdout, check.stdout)
  await assert.rejects(access(state), { code: 'ENOENT' })

  await mkdir(state, { recursive: true })
  const queue = openQueue(join(state, 'queue.sqlite'))
  const issue = {
    key: 'a'.repeat(32),
    identifier: 'OPS2-123',
    title: 'Example request',
    url: 'https://linear.app/example/issue/OPS2-123/example-request',
    followup: { id: 'internal-comment-id' },
  }
  queue.enqueue(issue)
  queue.save(issue.key, { stage: 'ANSWERED' })
  queue.close()

  receiver = spawn(process.execPath, [cli, 'serve'], options)
  let output = ''
  receiver.stderr.on('data', (chunk) => {
    output += chunk
  })
  const lines = createInterface({ input: receiver.stdout })
  let ready = false
  for await (const line of lines) {
    if (line.startsWith('Linear receiver listening at')) {
      ready = true
      break
    }
  }
  assert.ok(ready, output)

  const origin = `http://${host}:${port}`
  const address = `${origin}/api/v1/runs`
  const headers = { authorization: `Bearer ${token}` }
  assert.equal((await fetch(address)).status, 401)
  assert.equal((await fetch(address, { headers: { authorization: 'Bearer wrong-token' } })).status, 401)
  assert.equal((await fetch(address, { method: 'POST', headers })).status, 405)
  for (const query of ['?limit=0', '?limit=101', '?limit=1&limit=2', '?unknown=true']) {
    const invalid = await fetch(address + query, { headers })
    assert.equal(invalid.status, 400)
    assert.deepEqual(await invalid.json(), { error: 'invalid_query' })
  }
  const response = await fetch(`${address}?limit=1`, { headers })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const result = await response.json()
  assert.deepEqual(result, {
    runs: [
      {
        id: issue.key,
        issue: { identifier: issue.identifier, title: issue.title, url: issue.url },
        stage: 'ANSWERED',
        attempts: 0,
        sessionId: `ses_${issue.key}`,
      },
    ],
  })
  const listed = await exec(process.execPath, [cli, 'runs', '1'], options)
  assert.deepEqual(JSON.parse(listed.stdout), result)
  await assert.rejects(exec(process.execPath, [cli, 'runs', '0'], options), /Limit must be/)

  const body = JSON.stringify({ webhookTimestamp: Date.now() })
  const webhook = await fetch(`${origin}/webhooks/linear`, {
    method: 'POST',
    headers: { 'linear-signature': createHmac('sha256', secret).update(body).digest('hex') },
    body,
  })
  assert.equal(webhook.status, 200)
})

test('the renamed CLI reads the existing default run history', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'spinningcogs-legacy-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const state = join(home, '.local/state/factoryspan')
  await mkdir(state, { recursive: true })
  const queue = openQueue(join(state, 'queue.sqlite'))
  const issue = {
    key: 'b'.repeat(32),
    identifier: 'OPS-124',
    title: 'Existing run',
    url: 'https://linear.app/example/issue/OPS-124/existing-run',
  }
  queue.enqueue(issue)
  queue.close()

  const { stdout } = await exec(process.execPath, [cli, 'runs'], {
    env: { HOME: home },
  })
  assert.equal(JSON.parse(stdout).runs[0].id, issue.key)
  await assert.rejects(access(join(home, '.local/state/spinningcogs')), { code: 'ENOENT' })
})
