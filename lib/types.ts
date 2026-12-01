export type Role = 'GUEST' | 'BRIDE' | 'GROOM'
export type Recipient = 'BRIDE' | 'GROOM' | 'BOTH'

export interface Profile {
  id: string
  full_name: string
  avatar_path: string | null
}

export interface Wedding {
  id: string
  title: string
  wedding_date: string | null
  venue: string | null
  location: string | null
  description: string | null
  timezone: string
  submissions_closed: boolean
  submissions_close_at: string | null
  closed_at: string | null
}

export interface SessionContext {
  userId: string
  email: string
  role: Role
  weddingId: string
  profile: Profile
}

export interface Message {
  id: string
  conversation_id: string
  wedding_id: string
  sender_id: string | null
  recipient: Recipient
  kind: 'text' | 'image' | 'voice'
  body: string | null
  media_path: string | null
  duration_seconds: number | null
  client_id: string | null
  created_at: string
  deleted_at: string | null
  message_reads?: { user_id: string; read_at: string }[]
}

export const CLOSED_MESSAGE = 'You are not allowed to perform this task. The wedding is over.'

export function isSubmissionOpen(w: Pick<Wedding, 'submissions_closed' | 'submissions_close_at'> | null | undefined) {
  if (!w) return false
  if (w.submissions_closed) return false
  if (w.submissions_close_at && new Date(w.submissions_close_at).getTime() <= Date.now()) return false
  return true
}

export function portalFor(role: Role) {
  return role === 'GUEST' ? '/guest/stories' : '/couple/guests'
}
