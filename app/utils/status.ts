/**
 * One status → tone map for the whole portal (shared with the admin, SaniyaParts/docs/DESIGN.md).
 * green: done · amber: waiting on someone · red: needs action or failed · blue: in progress ·
 * grey: closed. Colour is always paired with a label.
 */
export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const tones: Record<string, Tone> = {
  verified: 'success', active: 'success', paid: 'success', delivered: 'success', completed: 'success', resolved: 'success',
  published: 'success', approved: 'success', ready: 'success', quoted: 'success', converted: 'success', accepted: 'success',
  pending: 'warning', pending_confirmation: 'warning', pending_acceptance: 'warning', under_review: 'warning', open: 'warning',
  awaiting_quotations: 'warning', partially_quoted: 'warning', partially_paid: 'warning', return_requested: 'warning',
  scheduled: 'warning', issued: 'warning', notified: 'warning', matched: 'warning',
  rejected: 'danger', escalated: 'danger', failed: 'danger', past_due: 'danger', overdue: 'danger', blocked: 'danger',
  disputed: 'danger', suspended: 'danger',
  processing: 'info', confirmed: 'info', assigned: 'info', picked_up: 'info', ready_for_pickup: 'info', dispatched: 'info',
  out_for_delivery: 'info', matching: 'info', submitted: 'info', revised: 'info', viewed: 'info', trialing: 'info', sent: 'info',
  applied: 'success',
  // Workshop job cards (roadmap B2)
  waiting: 'warning', waiting_parts: 'warning', in_progress: 'info', done: 'success',
  // Supplier invoices (roadmap B7)
  review: 'warning', saved: 'success',
  draft: 'neutral', paused: 'neutral', cancelled: 'neutral', expired: 'neutral', void: 'neutral', withdrawn: 'neutral',
  closed: 'neutral', hidden: 'neutral', declined: 'neutral', refunded: 'neutral',
}

export const toneOf = (status: string | null | undefined): Tone => (status ? (tones[status] ?? 'neutral') : 'neutral')

export const toneClass: Record<Tone, string> = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  neutral: 'bg-neutral-soft text-neutral',
}

export const dotClass: Record<Tone, string> = {
  success: 'bg-success-dot',
  warning: 'bg-warning-dot',
  danger: 'bg-danger-dot',
  info: 'bg-info-dot',
  neutral: 'bg-neutral-dot',
}

/** Pill classes for a status (used with the existing `rounded-full px-2 py-0.5 text-xs` markup). */
export const statusClass = (status: string | null | undefined) => toneClass[toneOf(status)]
