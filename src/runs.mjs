import { DatabaseSync } from 'node:sqlite'
import { sessionIds } from './engine/jobs.mjs'

export const RUNS_PATH = '/api/v1/runs'

export function parseRunLimit(value) {
  if (value === undefined) return 25
  if (!/^(?:[1-9]\d?|100)$/.test(value)) throw new Error('Limit must be an integer from 1 to 100.')
  return Number(value)
}

export function readRuns(path, limit) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    const rows = db
      .prepare('SELECT key, issue, stage, attempts FROM jobs ORDER BY rowid DESC LIMIT ?')
      .all(limit)
    return rows.map(({ key, issue, stage, attempts }) => {
      const { identifier, title, url } = JSON.parse(issue)
      return {
        id: key,
        issue: { identifier, title, url },
        stage,
        attempts,
        sessionId: sessionIds(key).sessionId,
      }
    })
  } finally {
    db.close()
  }
}
