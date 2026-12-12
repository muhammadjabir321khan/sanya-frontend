import { statusClass } from './status'
import type { QuotationStatus, RfqStatus } from '~/types/api'

export const SHARJAH_AREAS = ['industrial_area_1', 'industrial_area_2', 'industrial_area_3', 'industrial_area_4', 'industrial_area_6', 'industrial_area_8', 'al_sajaa'] as const

export function rfqStatusClass(status: RfqStatus): string {
  return statusClass(status)
}

export function quotationStatusClass(status: QuotationStatus): string {
  return statusClass(status)
}

/** "in 2 days", "3 hours ago" in the UI locale. */
export function relativeTime(iso: string | null, locale = 'en'): string {
  if (!iso) return ''
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat(locale === 'ar' ? 'ar-AE-u-nu-latn' : 'en', { numeric: 'auto' })
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 86400], ['hour', 3600], ['minute', 60]]
  for (const [unit, secs] of units) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit)
  }
  return rtf.format(Math.round(diff), 'second')
}

export function formatDate(iso: string | null, locale = 'en'): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(locale === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

/** A calendar date ("2027-03-11") without a time, read as that day wherever the browser is. */
export function formatDay(date: string | null, locale = 'en'): string {
  if (!date) return '—'
  return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString(locale === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
