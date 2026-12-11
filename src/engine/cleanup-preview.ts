import { execFile } from 'node:child_process'
import { realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { openCodeConfig, repositoryDirectory, stateDirectory } from '../config.ts'
import { branchOf } from './handoff.ts'
import { openCodeClient, sessionIds } from './jobs.ts'
import type { Issue, OpenCodeRequest, OpenCodeSession } from './types.ts'
import { isIssueIdentifier } from './webhook.ts'

const exec = promisify(execFile)
const validKey = /^[0-9a-f]{32}$/

export function registeredWorktree(list: string, directory: string) {
  const entry = list.split('\0\0').find((item) => item.split('\0')[0] === `worktree ${directory}`)
  if (!entry) return null
  const fields = entry.split('\0')
  return {
    head: fields.find((field) => field.startsWith('HEAD '))?.slice(5),
    branch: fields.find((field) => field.startsWith('branch '))?.slice(7),
    locked: fields.some((field) => /^(?:locked|prunable)(?: |$)/.test(field)),
  }
}

interface CleanupPullRequest {
  merged?: boolean
  number?: number
  base?: { ref?: string; repo?: { full_name?: string } }
  head?: { ref?: string; sha?: string; repo?: { full_name?: string } }
}

export async function previewRun(
  row: { key: string; issue: Issue | null; stage: string },
  { githubRepo, api, getPr, worktrees, git, pathOnDisk }: {
    githubRepo: string
    api: OpenCodeRequest
    getPr: (number: string) => Promise<CleanupPullRequest | null>
    worktrees: string
    git: (...args: string[]) => Promise<string>
    pathOnDisk: (path: string) => Promise<string | null>
  }
) {
  const issue = row.issue
  if (!validKey.test(row.key) || issue?.key !== row.key || !isIssueIdentifier(issue?.identifier)) {
    return { result: 'skip', reason: 'Invalid run record.' }
  }
  const { sessionId } = sessionIds(row.key)
  const skip = (reason: string) => ({ ticket: issue.identifier, sessionId, result: 'skip', reason })
  if (row.stage !== 'draft_opened') {
    return skip(`No published draft recorded (stage: ${row.stage}).`)
  }

  const path = `/api/session/${sessionId}`
  const session = (await api<OpenCodeSession>(path, { allowMissing: true }))?.data
  const directory = join(worktrees, row.key)
  if (
    session?.id !== sessionId ||
    session.metadata?.linear_bridge?.key !== row.key ||
    session.location?.directory !== directory
  )
    return skip('Session missing or not linked to the worktree for this run.')

  const links = session.metadata.openchamber?.linked_issues
  if (
    !Array.isArray(links) ||
    !links.some((link) => link?.kind === 'linear' && link.url === issue.url)
  ) {
    return skip('Session is missing the original Linear link.')
  }
  const prPrefix = `https://github.com/${githubRepo}/pull/`
  const linkedPrs = links.filter(
    (link) => link?.kind === 'pull' && typeof link.url === 'string' && link.url.startsWith(prPrefix)
  )
  const prNumber = linkedPrs.length === 1 ? linkedPrs[0].url.slice(prPrefix.length) : ''
  if (!/^[1-9]\d*$/.test(prNumber)) return skip('No single matching pull request link.')
  const pr = await getPr(prNumber)
  const branch = branchOf(issue)
  if (
    pr?.merged !== true ||
    String(pr.number) !== prNumber ||
    pr.base?.ref !== 'main' ||
    pr.base?.repo?.full_name !== githubRepo ||
    pr.head?.repo?.full_name !== githubRepo ||
    pr.head.ref !== branch ||
    !pr.head.sha ||
    !/^[0-9a-f]{40}$/.test(pr.head.sha)
  )
    return skip('GitHub did not confirm that the branch for this run was merged into main.')

  const active = (await api<Record<string, unknown>>('/api/session/active'))?.data
  if (
    !active ||
    typeof active !== 'object' ||
    Array.isArray(active) ||
    Object.hasOwn(active, sessionId)
  ) {
    return skip('Session is active or its state cannot be confirmed.')
  }
  const inbox = (await api<{ type: string }[]>(`${path}/inbox`))?.data
  if (!Array.isArray(inbox) || inbox.some((item) => item.type !== 'synthetic')) {
    return skip('Session has pending input or its inbox cannot be confirmed.')
  }
  const localSessions = await api<{ id: string }[]>(
    `/api/session?directory=${encodeURIComponent(directory)}&limit=2`
  )
  if (
    localSessions?.data?.length !== 1 ||
    localSessions.data[0].id !== sessionId ||
    localSessions.cursor?.next
  ) {
    return skip('Other sessions use this worktree, or the session list is incomplete.')
  }

  const entry = registeredWorktree(await git('worktree', 'list', '--porcelain', '-z'), directory)
  if (
    !entry ||
    entry.locked ||
    entry.branch !== `refs/heads/${branch}` ||
    entry.head !== pr.head.sha ||
    (await pathOnDisk(directory)) !== directory
  )
    return skip('Worktree is missing, locked, or does not match the last commit in the merged PR.')
  if (
    await git(
      '-C',
      directory,
      'status',
      '--porcelain=v1',
      '--untracked-files=all',
      '--ignored=matching'
    )
  ) {
    return skip('Worktree contains changed, untracked, or ignored files.')
  }
  return {
    ticket: issue.identifier,
    sessionId,
    pr: `${prPrefix}${prNumber}`,
    worktree: directory,
    result: 'would-clean',
    actions: session.time?.archived ? ['remove worktree'] : ['archive session', 'remove worktree'],
  }
}

export async function runCleanupPreview(args: string[]) {
  if (args.length > 1 || (args.length && !isIssueIdentifier(args[0]))) {
    throw new Error('Usage: spinningcogs cleanup-preview [TEAM-123]')
  }
  const env = process.env
  const githubRepo = env.LINEAR_BRIDGE_GITHUB_REPO
  const githubToken = env.LINEAR_BRIDGE_GITHUB_TOKEN?.trim()
  if (!githubRepo || !/^[a-z\d-]+\/[a-z\d._-]+$/i.test(githubRepo) || !githubToken) {
    throw new Error('Set LINEAR_BRIDGE_GITHUB_REPO and LINEAR_BRIDGE_GITHUB_TOKEN.')
  }
  const state = stateDirectory(env)
  const worktrees = await realpath(join(state, 'worktrees'))
  const repo = await repositoryDirectory(env)
  const api = openCodeClient(openCodeConfig(env))
  const getPr = async (number: string): Promise<CleanupPullRequest | null> => {
    const response = await fetch(`https://api.github.com/repos/${githubRepo}/pulls/${number}`, {
      headers: {
        authorization: `Bearer ${githubToken}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`GitHub PR lookup failed (${response.status}).`)
    return (await response.json()) as CleanupPullRequest | null
  }
  const git = async (...parameters: string[]) =>
    (
      await exec('git', ['-C', repo, ...parameters], {
        env: { PATH: env.PATH, HOME: env.HOME, GIT_OPTIONAL_LOCKS: '0' },
        timeout: 10_000,
      })
    ).stdout
  const db = new DatabaseSync(join(state, 'queue.sqlite'), { readOnly: true })
  let rows
  try {
    rows = db.prepare('SELECT key, stage, issue FROM jobs ORDER BY rowid DESC').all() as
      { key: string; stage: string; issue: string }[]
  } finally {
    db.close()
  }
  let found = false
  for (const row of rows) {
    const issue: Issue | null = JSON.parse(row.issue)
    if (args.length && issue?.identifier !== args[0]) continue
    found = true
    const result = await previewRun(
      { ...row, issue },
      {
        githubRepo,
        api,
        getPr,
        worktrees,
        git,
        pathOnDisk: (path) => realpath(path).catch(() => null),
      }
    )
    console.info(JSON.stringify(result))
  }
  if (!found) console.info('No matching runs.')
  console.info('Dry run only. No sessions were archived or worktrees removed.')
}
