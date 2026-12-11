import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import type { OpenCodeModel } from './engine/types.ts'

const exec = promisify(execFile)

export function appSetting(name: string, env = process.env) {
  return env[`SPINNINGCOGS_${name}`] ?? env[`FACTORYSPAN_${name}`]
}

export function stateDirectory(env = process.env) {
  const state = env.LINEAR_BRIDGE_STATE_DIR
  if (state != null) {
    if (!isAbsolute(state)) throw new Error('LINEAR_BRIDGE_STATE_DIR must be an absolute path.')
    return state
  }
  const stateRoot = join(homedir(), '.local/state')
  const legacyState = join(stateRoot, 'factoryspan')
  // Keep existing worktrees at the paths recorded by Git and OpenCode.
  return statSync(legacyState, { throwIfNoEntry: false })
    ? legacyState
    : join(stateRoot, 'spinningcogs')
}

export function queuePath(env = process.env) {
  return join(stateDirectory(env), 'queue.sqlite')
}

export async function repositoryDirectory(env = process.env) {
  const directory = appSetting('REPO_DIR', env)
  if (!directory || !isAbsolute(directory)) {
    throw new Error('Set SPINNINGCOGS_REPO_DIR to the absolute path of the target Git checkout.')
  }
  try {
    const path = await realpath(directory)
    const git = (...args: string[]) => exec('git', ['-C', path, ...args], {
      env: { PATH: env.PATH, HOME: env.HOME, GIT_OPTIONAL_LOCKS: '0' },
      timeout: 10_000,
    })
    const { stdout } = await git('rev-parse', '--show-toplevel')
    if (await realpath(stdout.trimEnd()) === path) {
      await git('rev-parse', '--verify', 'HEAD')
      return path
    }
  } catch {
    // Report the configuration error without including local Git output.
  }
  throw new Error('SPINNINGCOGS_REPO_DIR must point to the root of a Git checkout with a commit.')
}

export function openCodeConfig(env = process.env) {
  const origin = new URL(env.LINEAR_BRIDGE_OPENCODE_URL ?? 'http://127.0.0.1:4096')
  if (
    origin.protocol !== 'http:' ||
    origin.hostname !== '127.0.0.1' ||
    origin.href !== `${origin.origin}/`
  ) {
    throw new Error('OpenCode URL must be a plain HTTP loopback origin on 127.0.0.1.')
  }
  const password =
    env.LINEAR_BRIDGE_OPENCODE_PASSWORD || env.OPENCODE_PASSWORD || env.OPENCODE_SERVER_PASSWORD
  if (!password) throw new Error('Set LINEAR_BRIDGE_OPENCODE_PASSWORD.')
  return {
    origin: origin.origin,
    username: env.LINEAR_BRIDGE_OPENCODE_USERNAME || env.OPENCODE_SERVER_USERNAME || 'opencode',
    password,
  }
}

export function configuredModel(name: string, fallback: OpenCodeModel, env = process.env): OpenCodeModel {
  const value = appSetting(name, env)?.trim()
  const variant = appSetting(`${name}_VARIANT`, env)?.trim()
  if (!value) return { ...fallback, variant: variant || fallback.variant }
  const match = /^([^/\s]+)\/(\S+)$/.exec(value)
  if (!match) throw new Error(`SPINNINGCOGS_${name} must use provider/model format.`)
  return { providerID: match[1], id: match[2], ...(variant && { variant }) }
}
