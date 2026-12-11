export interface Issue {
  key: string
  issueId: string
  assigneeId?: string
  identifier: string
  title: string
  url: string
  followup?: { id: string; planOnly?: boolean }
  checkedApprovalId?: string
}

export interface Scope {
  organizationId: string
  actorId: string
  operatorEmail?: string
  teamId: string
  statusId: string
  assigneeId: string
}

export interface Job {
  issue: Issue
  stage: string
  attempts: number
  intakeStarted: number | null
}

export interface JobUpdate {
  stage: string
  due?: number
  attempts?: number
  intakeStarted?: number | null
  issue?: Issue
}

export interface CommentDelivery {
  id: string
  issueId: string
}

export interface PendingComment {
  id: string
  expectedPlan: string | null
  issue: Issue
  stage: string
}

export interface ResumedJob {
  issue: Issue
  stage: 'intake' | 'review'
}

export interface OpenCodeModel {
  providerID: string
  id: string
  variant?: string
}

export interface OpenCodeMessage {
  type: string
  id?: string
  text?: string
  agent?: string
  finish?: string
  error?: unknown
  outcome?: string
  time?: { created?: number }
  content?: {
    type: string
    text?: string
    name?: string
    state?: { status?: string; input?: Record<string, unknown> }
  }[]
}

export interface OpenCodeSession {
  id: string
  agent: string
  location?: { directory?: string }
  model?: OpenCodeModel
  metadata?: {
    linear_bridge?: { key?: string }
    openchamber?: {
      linked_issues?: { kind: string; url: string }[]
    }
  }
  time?: { archived?: number }
}

export interface OpenCodeRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH'
  body?: unknown
  allowMissing?: boolean
  timeoutMs?: number
}

export type OpenCodeRequest = <Data = unknown>(
  path: string,
  options?: OpenCodeRequestOptions
) => Promise<{ data?: Data; cursor?: { next?: string } } | null>
