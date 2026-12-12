<script setup lang="ts">
import { Download, Link2, RefreshCw, Unplug } from 'lucide-vue-next'

/*
 * Settings → Accounting (roadmap B10): connect Zoho Books so invoices and payments are sent there,
 * or download them for Tally, QuickBooks or Excel. Zoho's sign-in returns to this page with
 * ?code&state, which is handed to the API here. Needs `accounting.manage` (owners by default).
 */
definePageMeta({ layout: 'portal', middleware: 'auth', needsCompany: true })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('acct.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const { token, companyId } = useSessionCookies()

type Connection = {
  id: string
  status: 'connected' | 'needs_reconnect'
  organization: { id: string; name: string } | null
  settings: { sales: boolean; purchases: boolean; auto: boolean; since: string | null; vat_tax_id: string | null; purchase_account_id: string | null }
  connected_by: string | null
  connected_at: string
  last_synced_at: string | null
  last_error: string | null
  counts: { synced: number; failed: number; waiting: number }
}
type Overview = { can_sell: boolean; can_buy: boolean; zoho: { available: boolean; connection: Connection | null }; ledgers: Record<string, string> }
type Options = { organizations: { id: string; name: string; currency: string | null }[]; taxes: { id: string; name: string; percent: number }[]; accounts: { id: string; name: string }[] }
type RecordRow = { id: number; kind: string; reference: string; amount: string; status: 'synced' | 'failed'; error: string | null; attempts: number; updated_at: string }

const data = ref<Overview | null>(null)
const loadError = ref(false)
const notice = ref('')
const problem = ref('')
const busy = ref('')
const errorOf = (e: unknown) => {
  const err = toApiError(e)
  return Object.values(err.errors).flat()[0] ?? err.message
}
async function load() {
  try {
    data.value = (await api<Overview>('/accounting')).data
  } catch {
    loadError.value = true
  }
}
const conn = computed(() => data.value?.zoho.connection ?? null)
const when = (iso: string | null) => (iso ? formatDate(iso, locale.value) : t('acct.never'))

// ── Zoho Books ───────────────────────────────────────────────────────────
async function connect() {
  busy.value = 'connect'
  problem.value = ''
  try {
    window.location.href = (await api<{ url: string }>('/accounting/zoho/start', { method: 'POST' })).data.url
  } catch (e) {
    problem.value = errorOf(e)
    busy.value = ''
  }
}
/** Back from Zoho's sign-in. */
async function finish() {
  const q = route.query
  if (!q.code && !q.error) return
  await router.replace({ query: {} })
  if (q.error || !q.state) {
    problem.value = t('acct.cancelled')
    return
  }
  busy.value = 'connect'
  try {
    await api('/accounting/zoho/finish', { method: 'POST', body: { code: q.code, state: q.state, accounts_server: q['accounts-server'] ?? null } })
    notice.value = t('acct.connected')
  } catch (e) {
    problem.value = errorOf(e)
  } finally {
    busy.value = ''
  }
}

const options = ref<Options | null>(null)
const editing = ref(false)
const form = reactive({ organization_id: '', sales: true, purchases: true, auto: true, since: '', vat_tax_id: '', purchase_account_id: '' })
async function openSettings() {
  if (!conn.value) return
  busy.value = 'options'
  problem.value = ''
  try {
    options.value = (await api<Options>('/accounting/zoho/options')).data
    const s = conn.value.settings
    Object.assign(form, {
      organization_id: conn.value.organization?.id ?? options.value.organizations[0]?.id ?? '',
      sales: s.sales, purchases: s.purchases, auto: s.auto, since: s.since ?? '',
      vat_tax_id: s.vat_tax_id ?? '', purchase_account_id: s.purchase_account_id ?? '',
    })
    editing.value = true
  } catch (e) {
    problem.value = errorOf(e)
    await load()
  } finally {
    busy.value = ''
  }
}
async function saveSettings() {
  if (!conn.value) return
  busy.value = 'save'
  problem.value = ''
  const firstTime = !conn.value.organization
  try {
    await api('/accounting/zoho', {
      method: 'PUT',
      body: conn.value.organization
        ? { sales: form.sales, purchases: form.purchases, auto: form.auto, since: form.since || null, vat_tax_id: form.vat_tax_id || null, purchase_account_id: form.purchase_account_id || null }
        : { organization_id: form.organization_id },
    })
    await load()
    editing.value = false
    if (firstTime) await openSettings() // now the taxes and accounts of that organisation
    else notice.value = t('acct.saved')
  } catch (e) {
    problem.value = errorOf(e)
  } finally {
    busy.value = ''
  }
}
async function syncNow() {
  busy.value = 'sync'
  problem.value = ''
  try {
    const res = await api<Connection>('/accounting/zoho/sync', { method: 'POST' })
    notice.value = res.message ?? ''
    // The queue sends in the background: look again a few times.
    for (const wait of [0, 2000, 4000, 8000]) {
      await new Promise(r => setTimeout(r, wait))
      await load()
      if (log.open) await loadLog()
      if (!conn.value?.counts.waiting) break
    }
  } catch (e) {
    problem.value = errorOf(e)
  } finally {
    busy.value = ''
  }
}
async function disconnect() {
  if (!confirm(t('acct.disconnectConfirm'))) return
  busy.value = 'disconnect'
  try {
    await api('/accounting/zoho', { method: 'DELETE' })
    editing.value = false
    log.open = false
    notice.value = t('acct.disconnected')
    await load()
  } catch (e) {
    problem.value = errorOf(e)
  } finally {
    busy.value = ''
  }
}

const log = reactive({ open: false, filter: '' as '' | 'failed', rows: [] as RecordRow[] })
async function loadLog() {
  log.rows = (await api<RecordRow[]>('/accounting/zoho/records', { query: log.filter ? { status: log.filter } : {} })).data
}
async function toggleLog() {
  log.open = !log.open
  if (log.open) await loadLog()
}
watch(() => log.filter, () => log.open && loadLog())

// ── File exports ─────────────────────────────────────────────────────────
const today = new Date()
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const exp = reactive({
  format: 'tally' as 'tally' | 'csv',
  side: 'sales' as 'sales' | 'purchases',
  from: iso(new Date(today.getFullYear(), today.getMonth(), 1)),
  to: iso(today),
  ledgers: {} as Record<string, string>,
  busy: false,
  error: '',
})
const ledgerKeys = computed(() => exp.side === 'sales' ? ['party_group_sales', 'sales', 'output_vat'] : ['party_group_purchases', 'purchases', 'input_vat'])
async function download() {
  exp.busy = true
  exp.error = ''
  try {
    if (exp.format === 'tally') localStorage.setItem('sp-tally-ledgers', JSON.stringify(exp.ledgers))
    const query: Record<string, string> = { format: exp.format, side: exp.side, from: exp.from, to: exp.to }
    if (exp.format === 'tally') for (const k of ledgerKeys.value) query[`ledgers[${k}]`] = exp.ledgers[k] ?? ''
    const blob = await $fetch<Blob>('/accounting/export', {
      baseURL: config.public.apiBase,
      query,
      responseType: 'blob',
      headers: {
        Accept: exp.format === 'tally' ? 'application/xml' : 'text/csv',
        ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}),
        ...(companyId.value ? { 'X-Company-Id': companyId.value } : {}),
      },
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `saniyaparts-${exp.side}-${exp.from}-to-${exp.to}.${exp.format === 'tally' ? 'xml' : 'csv'}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (e) {
    exp.error = errorOf(e)
  } finally {
    exp.busy = false
  }
}

onMounted(async () => {
  await finish()
  await load()
  if (data.value) {
    if (!data.value.can_sell) exp.side = 'purchases'
    let saved: Record<string, string> = {}
    try { saved = JSON.parse(localStorage.getItem('sp-tally-ledgers') ?? '{}') } catch { /* ignore */ }
    exp.ledgers = { ...data.value.ledgers, ...saved }
  }
  // Just connected with one organisation chosen for us: show the settings to confirm.
  if (conn.value && (!conn.value.organization || notice.value === t('acct.connected'))) await openSettings()
})
const ids = { org: useId(), since: useId(), tax: useId(), account: useId(), format: useId(), side: useId(), from: useId(), to: useId() }
</script>

<template>
  <div class="max-w-4xl space-y-6">
    <PageHeader :title="$t('acct.title')" :description="$t('acct.intro')" />

    <p v-if="loadError" class="card text-sm text-slate-600">{{ $t('acct.noAccess') }}</p>
    <p v-if="notice" class="card border-success/30 bg-success-soft/40 text-sm" role="status">{{ notice }}</p>
    <p v-if="problem" class="card border-danger/30 bg-danger-soft/40 text-sm" role="alert">{{ problem }}</p>

    <template v-if="data">
      <!-- Zoho Books -->
      <section class="card space-y-4" :aria-label="$t('acct.zoho')">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="font-semibold">{{ $t('acct.zoho') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('acct.zohoHint') }}</p>
          </div>
          <StatusPill v-if="conn" :tone="conn.status === 'connected' ? 'success' : 'warning'" :label="conn.status === 'connected' ? $t('acct.statusOn') : $t('acct.statusReconnect')" />
        </div>

        <p v-if="!data.zoho.available" class="text-sm text-slate-600">{{ $t('acct.zohoUnavailable') }}</p>

        <template v-else-if="!conn || conn.status === 'needs_reconnect'">
          <ul class="list-disc space-y-1 ps-5 text-sm text-slate-600">
            <li v-if="data.can_sell">{{ $t('acct.sendsSales') }}</li>
            <li v-if="data.can_buy">{{ $t('acct.sendsPurchases') }}</li>
            <li>{{ $t('acct.sendsOnce') }}</li>
          </ul>
          <p v-if="conn?.last_error" class="text-sm text-danger">{{ conn.last_error }}</p>
          <button type="button" class="btn-primary" :disabled="!!busy" @click="connect"><Link2 class="size-4" aria-hidden="true" />{{ conn ? $t('acct.reconnect') : $t('acct.connect') }}</button>
        </template>

        <template v-else>
          <dl class="grid gap-3 text-sm sm:grid-cols-3">
            <div><dt class="text-slate-500">{{ $t('acct.organization') }}</dt><dd class="font-medium">{{ conn.organization?.name ?? $t('acct.chooseOrg') }}</dd></div>
            <div><dt class="text-slate-500">{{ $t('acct.lastSync') }}</dt><dd class="font-medium">{{ when(conn.last_synced_at) }}</dd></div>
            <div><dt class="text-slate-500">{{ $t('acct.connectedBy') }}</dt><dd class="font-medium">{{ conn.connected_by ?? '—' }}</dd></div>
          </dl>
          <div v-if="conn.organization" class="grid grid-cols-3 gap-3 text-center" data-testid="sync-counts">
            <div class="rounded-xl bg-slate-50 p-3"><p class="text-2xl font-semibold">{{ conn.counts.synced }}</p><p class="text-xs text-slate-500">{{ $t('acct.countSynced') }}</p></div>
            <div class="rounded-xl bg-slate-50 p-3"><p class="text-2xl font-semibold">{{ conn.counts.waiting }}</p><p class="text-xs text-slate-500">{{ $t('acct.countWaiting') }}</p></div>
            <div class="rounded-xl p-3" :class="conn.counts.failed ? 'bg-danger-soft/50' : 'bg-slate-50'"><p class="text-2xl font-semibold">{{ conn.counts.failed }}</p><p class="text-xs text-slate-500">{{ $t('acct.countFailed') }}</p></div>
          </div>
          <p v-if="conn.organization" class="text-xs text-slate-500">
            {{ conn.settings.since ? $t('acct.sinceSummary', { date: formatDay(conn.settings.since, locale) }) : $t('acct.sinceAll') }}
            · {{ conn.settings.auto ? $t('acct.autoOn') : $t('acct.autoOff') }}
          </p>
          <p v-if="conn.last_error" class="text-sm text-danger">{{ conn.last_error }}</p>

          <form v-if="editing && options" class="space-y-3 rounded-xl border border-slate-200 p-4" @submit.prevent="saveSettings">
            <template v-if="!conn.organization">
              <label class="label" :for="ids.org">{{ $t('acct.organization') }}</label>
              <select :id="ids.org" v-model="form.organization_id" class="input" required>
                <option v-for="o in options.organizations" :key="o.id" :value="o.id">{{ o.name }}{{ o.currency ? ` (${o.currency})` : '' }}</option>
              </select>
              <p class="text-xs text-slate-500">{{ $t('acct.orgOnce') }}</p>
            </template>
            <template v-else>
              <fieldset class="space-y-2">
                <legend class="label">{{ $t('acct.whatToSend') }}</legend>
                <label v-if="data.can_sell" class="flex items-start gap-2 text-sm"><input v-model="form.sales" type="checkbox" class="mt-0.5">{{ $t('acct.sendsSales') }}</label>
                <label v-if="data.can_buy" class="flex items-start gap-2 text-sm"><input v-model="form.purchases" type="checkbox" class="mt-0.5">{{ $t('acct.sendsPurchases') }}</label>
                <label class="flex items-start gap-2 text-sm"><input v-model="form.auto" type="checkbox" class="mt-0.5">{{ $t('acct.auto') }}</label>
              </fieldset>
              <div class="grid gap-3 sm:grid-cols-3">
                <div>
                  <label class="label" :for="ids.since">{{ $t('acct.since') }}</label>
                  <input :id="ids.since" v-model="form.since" type="date" class="input" :max="iso(today)">
                </div>
                <div>
                  <label class="label" :for="ids.tax">{{ $t('acct.vatTax') }}</label>
                  <select :id="ids.tax" v-model="form.vat_tax_id" class="input">
                    <option value="">{{ $t('acct.noTax') }}</option>
                    <option v-for="x in options.taxes" :key="x.id" :value="x.id">{{ x.name }} ({{ x.percent }}%)</option>
                  </select>
                </div>
                <div v-if="data.can_buy">
                  <label class="label" :for="ids.account">{{ $t('acct.purchaseAccount') }}</label>
                  <select :id="ids.account" v-model="form.purchase_account_id" class="input">
                    <option value="">—</option>
                    <option v-for="a in options.accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
                  </select>
                </div>
              </div>
              <p class="text-xs text-slate-500">{{ $t('acct.taxNote') }}</p>
            </template>
            <div class="flex gap-2">
              <button type="submit" class="btn-primary" :disabled="!!busy">{{ $t('acct.saveSettings') }}</button>
              <button v-if="conn.organization" type="button" class="btn-ghost" @click="editing = false">{{ $t('common.cancel') }}</button>
            </div>
          </form>

          <div class="flex flex-wrap gap-2">
            <button v-if="conn.organization" type="button" class="btn-primary" :disabled="!!busy" @click="syncNow"><RefreshCw class="size-4" :class="{ 'animate-spin': busy === 'sync' }" aria-hidden="true" />{{ $t('acct.syncNow') }}</button>
            <button v-if="!editing" type="button" class="btn-secondary" :disabled="!!busy" @click="openSettings">{{ conn.organization ? $t('acct.settings') : $t('acct.chooseOrg') }}</button>
            <button v-if="conn.organization" type="button" class="btn-ghost" @click="toggleLog">{{ log.open ? $t('acct.hideLog') : $t('acct.showLog') }}</button>
            <button type="button" class="btn-ghost text-danger" :disabled="!!busy" @click="disconnect"><Unplug class="size-4" aria-hidden="true" />{{ $t('acct.disconnect') }}</button>
          </div>

          <div v-if="log.open" class="space-y-2">
            <div class="flex gap-2 text-sm">
              <button type="button" class="btn-ghost px-2 py-1" :class="{ 'bg-slate-100': !log.filter }" @click="log.filter = ''">{{ $t('acct.logAll') }}</button>
              <button type="button" class="btn-ghost px-2 py-1" :class="{ 'bg-slate-100': log.filter === 'failed' }" @click="log.filter = 'failed'">{{ $t('acct.logFailed') }}</button>
            </div>
            <table class="w-full text-xs">
              <caption class="sr-only">{{ $t('acct.log') }}</caption>
              <thead class="text-slate-500">
                <tr><th class="py-1 text-start font-medium">{{ $t('acct.col.document') }}</th><th class="py-1 text-start font-medium">{{ $t('acct.col.reference') }}</th><th class="py-1 text-end font-medium">{{ $t('acct.col.amount') }}</th><th class="py-1 ps-4 text-start font-medium">{{ $t('acct.col.status') }}</th><th class="py-1 text-start font-medium">{{ $t('acct.col.when') }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="r in log.rows" :key="r.id" class="border-t border-slate-100 align-top">
                  <td class="py-1.5">{{ $t(`acct.kind.${r.kind}`) }}</td>
                  <td class="py-1.5 font-mono" dir="ltr">{{ r.reference }}</td>
                  <td class="py-1.5 text-end tabular-nums">{{ formatMoney(r.amount, locale) }}</td>
                  <td class="py-1.5 ps-4">
                    <StatusPill :tone="r.status === 'synced' ? 'success' : 'danger'" :label="$t(`acct.recordStatus.${r.status}`)" />
                    <p v-if="r.error" class="mt-1 text-danger">{{ r.error }}</p>
                  </td>
                  <td class="py-1.5">{{ formatDate(r.updated_at, locale) }}</td>
                </tr>
                <tr v-if="!log.rows.length"><td colspan="5" class="py-2 text-slate-500">{{ $t('acct.logEmpty') }}</td></tr>
              </tbody>
            </table>
          </div>
        </template>
      </section>

      <!-- File exports -->
      <section class="card space-y-4" :aria-label="$t('acct.export')">
        <div>
          <h2 class="flex items-center gap-2 font-semibold"><Download class="size-4" aria-hidden="true" />{{ $t('acct.export') }}</h2>
          <p class="text-sm text-slate-500">{{ $t('acct.exportHint') }}</p>
        </div>
        <form class="space-y-3" @submit.prevent="download">
          <div class="grid gap-3 sm:grid-cols-4">
            <div>
              <label class="label" :for="ids.format">{{ $t('acct.format') }}</label>
              <select :id="ids.format" v-model="exp.format" class="input">
                <option value="tally">{{ $t('acct.formatTally') }}</option>
                <option value="csv">{{ $t('acct.formatCsv') }}</option>
              </select>
            </div>
            <div>
              <label class="label" :for="ids.side">{{ $t('acct.side') }}</label>
              <select :id="ids.side" v-model="exp.side" class="input">
                <option v-if="data.can_sell" value="sales">{{ $t('acct.sideSales') }}</option>
                <option v-if="data.can_buy" value="purchases">{{ $t('acct.sidePurchases') }}</option>
              </select>
            </div>
            <div><label class="label" :for="ids.from">{{ $t('acct.from') }}</label><input :id="ids.from" v-model="exp.from" type="date" class="input" required></div>
            <div><label class="label" :for="ids.to">{{ $t('acct.to') }}</label><input :id="ids.to" v-model="exp.to" type="date" class="input" required :min="exp.from"></div>
          </div>
          <fieldset v-if="exp.format === 'tally'" class="space-y-2">
            <legend class="label">{{ $t('acct.ledgers') }}</legend>
            <div class="grid gap-3 sm:grid-cols-3">
              <label v-for="k in ledgerKeys" :key="k" class="text-sm">
                <span class="block text-xs text-slate-500">{{ $t(`acct.ledger.${k}`) }}</span>
                <input v-model="exp.ledgers[k]" class="input" maxlength="100">
              </label>
            </div>
            <p class="text-xs text-slate-500">{{ $t('acct.tallyHow') }}</p>
          </fieldset>
          <p v-else class="text-xs text-slate-500">{{ $t('acct.csvHow') }}</p>
          <p v-if="exp.error" class="field-error" role="alert">{{ exp.error }}</p>
          <button type="submit" class="btn-primary" :disabled="exp.busy"><Download class="size-4" aria-hidden="true" />{{ $t('acct.download') }}</button>
        </form>
      </section>
    </template>
  </div>
</template>
