import { execFile, type ExecFileOptions } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promisify } from 'node:util'
import type { sessionIds } from './jobs.ts'
import type {
  Issue, Job, JobUpdate, OpenCodeMessage, OpenCodeRequest, OpenCodeSession, Scope,
} from './types.ts'

const exec = promisify(execFile)
const checkpointMs = 2 * 60 * 60_000

export function reviewResult(messages: OpenCodeMessage[], automaticPromptId: string) {
  if (!messages.some((message) => message.type === 'user' && message.id === automaticPromptId))
    return null
  const index = messages.findLastIndex((message) => message.type === 'user')
  const prompt = messages[index]
  if (prompt.id !== automaticPromptId) return 'blocked'

  const turn = messages.slice(index + 1)
  const idle = turn.findLastIndex((message) => message.type === 'idle')
  if (idle < 0) return null
  const last = turn.slice(0, idle).findLast((message) => message.type === 'assistant')
  const text = last?.content
    ?.filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('\n')
  const result = text?.trim().split('\n').at(-1)
  return turn[idle].outcome === 'succeeded' &&
    last?.agent === 'linear-implement' &&
    last.finish === 'stop' &&
    !last.error &&
    result === 'LINEAR_BRIDGE_RESULT: VERIFIED' &&
    text?.match(/^LINEAR_BRIDGE_RESULT:/gm)?.length === 1
    ? 'verified'
    : 'blocked'
}

export async function followReview(
  { issue, stage, intakeStarted, attempts = 0 }: Job,
  { api, handoff, ids }: {
    api: OpenCodeRequest
    handoff: Pick<ReturnType<typeof makeHandoff>, 'notify' | 'publish'>
    ids: ReturnType<typeof sessionIds>
  },
  now: number
): Promise<JobUpdate> {
  const path = `/api/session/${ids.sessionId}`
  const result = await api<OpenCodeMessage[]>(`${path}/message?order=desc&limit=80`)
  if (!Array.isArray(result?.data)) throw new Error('OpenCode returned invalid review messages')
  const verdict = reviewResult(result.data.toReversed(), ids.implementId)
  if (!verdict) {
    if (stage === 'review' && now >= Number(intakeStarted) + checkpointMs) {
      await handoff.notify(
        issue,
        ids.sessionId,
        'checkpoint',
        'Two-hour checkpoint: the implementation has not been handed off. Check the session for progress or pending permission requests.'
      )
      return { stage: 'review_late' }
    }
    return { stage, due: now + 15_000 }
  }
  if (verdict === 'blocked') {
    await handoff.notify(
      issue,
      ids.sessionId,
      'blocked',
      'Blocked: the implementation did not report verified changes. See the session for results or missing checks.'
    )
    return { stage: 'review_blocked' }
  }
  const session = (await api<OpenCodeSession>(path))?.data
  if (session?.metadata?.linear_bridge?.key !== issue.key)
    throw new Error('Unexpected review session')
  let publication
  try {
    publication = await handoff.publish(issue, session, ids.sessionId)
  } catch (error) {
    if (attempts < 3) throw error
    publication = { blocked: 'The bridge could not publish the draft PR. Check the receiver log.' }
  }
  const { pr, blocked } = publication
  if (blocked) {
    await handoff.notify(
      issue,
      ids.sessionId,
      'blocked',
      `Blocked: ${blocked} The changes remain in OpenChamber.`
    )
    return { stage: 'review_blocked' }
  }
  await handoff.notify(
    issue,
    ids.sessionId,
    'draft',
    `Draft PR is ready for review: [Review the draft PR](${pr}). The implementation checks and any limits are in the OpenChamber session. Nothing was merged or deployed.`,
    pr
  )
  return { stage: 'draft_opened' }
}

function stableId(key: string, kind: string) {
  const hex = createHash('sha256').update(`${key}:${kind}`).digest('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export function branchOf(issue: Pick<Issue, 'identifier' | 'key'>) {
  return `linear/${issue.identifier.toLowerCase()}-${issue.key}`
}

interface LinearActor {
  id: string
  url?: string
  email?: string
}

interface LinearIssue {
  id: string
  archivedAt?: string | null
  state?: { id: string } | null
  assignee?: { id: string } | null
  team?: { id: string } | null
}

interface LinearComment {
  id: string
  body: string
  createdAt: string
  editedAt?: string | null
  user?: LinearActor | null
  issue?: LinearIssue | null
}

interface GitHubDraft {
  draft?: boolean
  state?: string
  number?: number
}

export function makeHandoff({
  api,
  worktrees,
  githubRepo,
  githubToken,
  linearKey,
  sessionOrigin,
  scope,
  fetcher = fetch,
  gitExec = exec,
}: {
  api: OpenCodeRequest
  worktrees: string
  githubRepo: string
  githubToken: string
  linearKey: string
  sessionOrigin: string
  scope: Pick<Scope, 'actorId' | 'operatorEmail' | 'teamId' | 'statusId' | 'assigneeId'>
  fetcher?: typeof fetch
  gitExec?: (file: string, args: string[], options: ExecFileOptions) => Promise<{ stdout: string }>
}) {
  if (!/^[a-z\d-]+\/[a-z\d._-]+$/i.test(githubRepo))
    throw new Error('Invalid LINEAR_BRIDGE_GITHUB_REPO')
  const web = new URL(sessionOrigin)
  if (web.protocol !== 'https:' || web.href !== `${web.origin}/`)
    throw new Error('Use an HTTPS OpenChamber origin')
  const sessionUrl = (id: string) => `${web.origin}/?session=${encodeURIComponent(id)}`
  const repoPath = `https://api.github.com/repos/${githubRepo}`
  const remote = `https://github.com/${githubRepo}.git`
  const base = 'main'
  const [owner] = githubRepo.split('/')
  const getJson = async <Data>(url: string, headers: Record<string, string>, body?: object): Promise<Data> => {
    const response = await fetcher(url, {
      method: body ? 'POST' : 'GET',
      headers: { ...headers, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error(`${new URL(url).hostname} returned ${response.status}`)
    return (await response.json()) as Data
  }
  const github = <Data>(path: string, body?: object) =>
    getJson<Data>(
      `${repoPath}${path}`,
      {
        authorization: `Bearer ${githubToken}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
      },
      body
    )
  const linear = async <Data>(query: string, variables: object) => {
    const response = await getJson<{ errors?: unknown[]; data?: Data }>(
      'https://api.linear.app/graphql',
      { authorization: linearKey },
      { query, variables }
    )
    if (response.errors?.length || !response.data) throw new Error('Linear rejected the request')
    return response.data
  }
  const currentIssue = (id: string) =>
    linear<{ viewer?: LinearActor; issue?: LinearIssue | null }>(
      'query Current($id: String!) { viewer { id } issue(id: $id) { id archivedAt state { id } assignee { id } team { id } } }',
      { id }
    )
  function verifyActor(viewer?: LinearActor): asserts viewer is LinearActor {
    if (viewer?.id !== scope.assigneeId)
      throw new Error('Linear key must belong to the configured assignee')
  }
  const git = async (directory: string, args: string[], auth = false) => {
    const env: NodeJS.ProcessEnv = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      GIT_TERMINAL_PROMPT: '0',
      GIT_ALLOW_PROTOCOL: 'https',
    }
    if (auth) {
      env.GIT_CONFIG_COUNT = '1'
      env.GIT_CONFIG_KEY_0 = 'http.https://github.com/.extraHeader'
      env.GIT_CONFIG_VALUE_0 = `Authorization: Basic ${Buffer.from(`x-access-token:${githubToken}`).toString('base64')}`
    }
    const { stdout } = await gitExec(
      'git',
      [
        '-C',
        directory,
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'http.followRedirects=false',
        '-c',
        'credential.helper=',
        ...args,
      ],
      { env, timeout: 60_000, maxBuffer: 1024 * 1024 }
    )
    return stdout
  }
  const safeFiles = (files: string[]) =>
    files.every(
      (file) =>
        !(
          /(?:^|\/)(?:\.env[^/]*|\.npmrc|\.netrc|\.gitmodules|\.gitattributes|\.github|wrangler[^/]*|[^/]+\.(?:pem|key|p12|pfx))(?:\/|$)/i.test(
            file
          ) || /^(?:scripts\/linear-bridge|\.opencode)(?:\/|$)/i.test(file)
        )
    )
  const prLink = (pr?: GitHubDraft | null) => {
    if (
      pr?.draft !== true ||
      pr.state !== 'open' ||
      typeof pr.number !== 'number' ||
      !Number.isSafeInteger(pr.number) ||
      pr.number < 1
    )
      return null
    return `https://github.com/${githubRepo}/pull/${pr.number}`
  }
  const postCommentOnce = async (issue: Issue, kind: string, body: string) => {
    const commentId = stableId(issue.key, kind)
    const check =
      'query Sent($id: ID!) { viewer { id } comments(filter: { id: { eq: $id } }, first: 1) { nodes { id } } }'
    const data = await linear<{ viewer?: LinearActor; comments?: { nodes?: { id: string }[] } }>(
      check, { id: commentId }
    )
    verifyActor(data.viewer)
    if (data.comments?.nodes?.some((comment) => comment.id === commentId)) return
    const sent = await linear<{ commentCreate?: { success?: boolean; comment?: { id: string } } }>(
      'mutation Notify($input: CommentCreateInput!) { commentCreate(input: $input) { success comment { id } } }',
      { input: { id: commentId, issueId: issue.issueId, body } }
    )
    if (!sent.commentCreate?.success || sent.commentCreate.comment?.id !== commentId)
      throw new Error('Linear did not confirm the comment')
  }

  return {
    async started(issue: Issue, id: string) {
      if (issue.followup) {
        await postCommentOnce(
          issue,
          `started:${issue.followup.id}`,
          `Started: SpinningCogs accepted your follow-up.\n\n[Open OpenChamber session](${sessionUrl(id)})`
        )
        return
      }
      await postCommentOnce(
        issue,
        'started',
        `Started: SpinningCogs accepted this issue and is setting up the session.\n\n[OpenChamber session (available after setup)](${sessionUrl(id)})`
      )
    },

    async readComment(issue: Issue, id: string) {
      if (!scope.operatorEmail) return null
      const data = await linear<{
        viewer?: LinearActor
        user?: LinearActor
        comments?: { nodes?: LinearComment[] }
      }>(
        `query Followup($actor: String!, $id: ID!) {
          viewer { id url }
          user(id: $actor) { id email }
          comments(filter: { id: { eq: $id } }, first: 1) {
            nodes { id body createdAt editedAt user { id } issue { id archivedAt state { id } assignee { id } team { id } } }
          }
        }`,
        { actor: scope.actorId, id }
      )
      verifyActor(data.viewer)
      const comment = data.comments?.nodes?.[0]
      const current = comment?.issue
      if (
        data.user?.id !== scope.actorId ||
        data.user.email?.toLowerCase() !== scope.operatorEmail ||
        comment?.id !== id ||
        comment.user?.id !== scope.actorId ||
        current?.id !== issue.issueId ||
        current.archivedAt ||
        current.state?.id !== scope.statusId ||
        current.assignee?.id !== scope.assigneeId ||
        current.team?.id !== scope.teamId
      )
        return null
      return {
        body: comment.body,
        createdAt: comment.createdAt,
        editedAt: comment.editedAt,
        mentionUrl: data.viewer.url,
      }
    },

    async notify(issue: Issue, id: string, kind: string, text: string, pr?: string) {
      const body = `${text}\n\n[Open OpenChamber session](${sessionUrl(id)})`
      if (issue.followup) kind = `${kind}:${issue.followup.id}`
      // The synthetic message has a stable ID and does not start another agent turn.
      const path = `/api/session/${id}`
      if (pr) {
        const session = (await api<OpenCodeSession>(path))?.data
        if (session?.metadata?.linear_bridge?.key !== issue.key)
          throw new Error('Unexpected handoff session')
        const metadata = session.metadata
        const current = metadata.openchamber?.linked_issues ?? []
        if (!current.some((link) => link.url === pr)) {
          await api(path, {
            method: 'PATCH',
            body: {
              metadata: {
                ...metadata,
                openchamber: {
                  ...metadata.openchamber,
                  linked_issues: [
                    ...current,
                    {
                      id: `${githubRepo}#${pr.split('/').at(-1)}`,
                      kind: 'pull',
                      number: Number(pr.split('/').at(-1)),
                      title: 'Review draft PR',
                      url: pr,
                      linkedAt: Date.now(),
                    },
                  ],
                },
              },
            },
          })
        }
      }
      await api(`${path}/synthetic`, {
        method: 'POST',
        body: {
          id: `msg_${issue.key}${stableId(issue.key, kind).slice(0, 8)}`,
          text,
          resume: false,
        },
      })

      await postCommentOnce(issue, kind, body)
    },

    async publish(issue: Issue, session: OpenCodeSession, id: string) {
      const branch = branchOf(issue)
      const list = await github<GitHubDraft[]>(
        `/pulls?${new URLSearchParams({ head: `${owner}:${branch}`, base, state: 'all' })}`
      )
      if (!Array.isArray(list)) throw new Error('GitHub returned an invalid PR list')
      if (list.length) {
        const pr = prLink(list.find((candidate) => candidate.state === 'open'))
        return pr
          ? { pr }
          : { blocked: 'A PR for this run already exists but is not an open draft.' }
      }
      const current = await currentIssue(issue.issueId)
      verifyActor(current.viewer)
      if (
        current.issue?.id !== issue.issueId ||
        current.issue.archivedAt ||
        current.issue.state?.id !== scope.statusId ||
        current.issue.assignee?.id !== scope.assigneeId ||
        current.issue.team?.id !== scope.teamId
      )
        return { blocked: 'The issue is no longer In Progress and assigned to the agent.' }
      const dir = `${worktrees}/${issue.key}`
      if (
        session.location?.directory !== dir ||
        (await git(dir, ['branch', '--show-current'])).trim() !== branch
      ) {
        return { blocked: 'The session is not on its dedicated review branch.' }
      }
      const resolve = async (ref: string) => (await git(dir, ['rev-parse', ref])).trim()
      const baseSha = (await github<{ object?: { sha?: string } }>(`/git/ref/heads/${base}`))?.object?.sha
      if (!baseSha || !/^[a-f0-9]{40}$/.test(baseSha))
        throw new Error('GitHub did not return the base commit')
      const title = `[${issue.identifier}]: ${issue.title}`
      const commitMessage = `Linear bridge review ${issue.key}`
      let head = await resolve('HEAD')
      if (
        head !== baseSha &&
        ((await resolve('HEAD^')) !== baseSha ||
          (await git(dir, ['log', '-1', '--format=%s'])).trim() !== commitMessage)
      )
        return { blocked: 'The worktree did not start from the current GitHub main branch.' }

      const beforeStage = (
        await git(dir, ['ls-files', '-m', '-d', '-o', '--exclude-standard', '-z'])
      )
        .split('\0')
        .filter(Boolean)
      if (!safeFiles(beforeStage))
        return { blocked: 'Sensitive or automation files require manual review.' }
      if (head === baseSha) await git(dir, ['add', '-A', '--', '.'])
      else if ((await git(dir, ['status', '--porcelain'])).trim()) {
        return { blocked: 'Files changed after the review commit.' }
      }
      const files = (
        await git(dir, ['diff', '--cached', '--no-renames', '--name-only', '-z', baseSha])
      )
        .split('\0')
        .filter(Boolean)
      if (!files.length) return { blocked: 'There are no changes to publish.' }
      if (!safeFiles(files))
        return { blocked: 'Sensitive or automation files require manual review.' }
      try {
        await git(dir, ['diff', '--cached', '--check', baseSha])
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 2)
          return { blocked: 'The diff check failed.' }
        throw error
      }
      if (head === baseSha) {
        await git(dir, ['-c', 'commit.gpgSign=false', 'commit', '-m', commitMessage])
        head = await resolve('HEAD')
      }
      if (!/^[a-f0-9]{40}$/.test(head)) throw new Error('Git did not return a review commit')
      if (
        (await git(dir, ['ls-remote', '--get-url', remote])).trim() !== remote ||
        (
          await git(dir, ['config', '--get-regexp', '^url\\..*\\.pushinsteadof$']).catch(
            (error: unknown) => {
              if (error && typeof error === 'object' && 'code' in error && error.code === 1) return ''
              throw error
            }
          )
        ).trim()
      )
        return { blocked: 'The Git push destination is rewritten by local configuration.' }
      await git(dir, ['push', remote, `${head}:refs/heads/${branch}`], true)
      const created = await github<GitHubDraft>('/pulls', {
        title: title.slice(0, 256),
        head: branch,
        base,
        draft: true,
        body: `[Linear issue](${issue.url}) · [OpenChamber session and verification](${sessionUrl(id)})\n\nGit diff check passed. Review the implementation checks and any limits in the session. No merge or deployment was requested.`,
      })
      const pr = prLink(created)
      if (!pr) throw new Error('GitHub did not confirm an open draft')
      return { pr }
    },
  }
}
