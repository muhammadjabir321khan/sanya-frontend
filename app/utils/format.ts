/** "AED 1,250.00" (Latin digits in both locales; prices are VAT inclusive). */
export function formatMoney(value: string | number, locale = 'en'): string {
  const n = typeof value === 'string' ? Number(value) : value
  const amount = n.toLocaleString(locale === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return locale === 'ar' ? `${amount} د.إ` : `AED ${amount}`
}

export const PART_CONDITIONS = ['new_genuine', 'new_oem', 'new_aftermarket', 'used', 'refurbished'] as const

/** Badge colours per condition. */
export function conditionClass(condition: string): string {
  return {
    new_genuine: 'bg-success-soft text-success',
    new_oem: 'bg-info-soft text-info',
    new_aftermarket: 'bg-slate-100 text-slate-700',
    used: 'bg-warning-soft text-warning',
    refurbished: 'bg-info-soft text-info',
  }[condition] ?? 'bg-slate-100 text-slate-700'
}

/** A small coloured dot for a condition, used beside its name on product cards. */
export function conditionDot(condition: string): string {
  return {
    new_genuine: 'bg-success-dot',
    new_oem: 'bg-sky-500',
    new_aftermarket: 'bg-slate-400',
    used: 'bg-warning-dot',
    refurbished: 'bg-violet-500',
  }[condition] ?? 'bg-slate-400'
}

/** Chat-style time: the hour today, "Yesterday", then the date. */
export function messageTime(iso: string, locale: string, t: (key: string) => string): string {
  const d = new Date(iso)
  const now = new Date()
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(now) - day(d)) / 86_400_000)
  const loc = locale === 'ar' ? 'ar-AE' : 'en-AE'
  if (diff === 0) return d.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' })
  if (diff === 1) return t('messages.yesterday')
  return d.toLocaleDateString(loc, { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })
}

/** A duration in minutes as "1 h 15 min" (Arabic: "1 س 15 د"). */
export function formatMinutes(minutes: number, locale = 'en'): string {
  const [h, m] = locale.startsWith('ar') ? ['س', 'د'] : ['h', 'min']
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} ${m}`
  return rest ? `${hours} ${h} ${rest} ${m}` : `${hours} ${h}`
}
