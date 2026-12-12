<script setup lang="ts">
import { Copy, KeyRound, Plus, RefreshCw, Send, Trash2, Webhook } from 'lucide-vue-next'

/*
 * Settings → Developers (roadmap B9): API keys and webhook endpoints. A key or a signing secret is
 * shown once, when it is made. Needs `developers.manage` (owners by default).
 */
definePageMeta({ layout: 'portal', middleware: 'auth', needsCompany: true })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('dev.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()

type Key = { id: string; name: string; prefix: string; scopes: string[]; created_by: string | null; created_at: string; expires_at: string | null; last_used_at: string | null; revoked_at: string | null; status: 'active' | 'revoked' | 'expired' }
type Endpoint = { id: string; url: string; events: string[]; description: string | null; active: boolean; disabled_reason: string | null; failures: number; last_success_at: string | null; last_failure_at: string | null }
type Delivery = { id: string; event: string; status: 'pending' | 'succeeded' | 'failed'; attempts: number; response_status: number | null; error: string | null; next_attempt_at: string | null; created_at: string; payload: unknown }
type Settings = { enabled: boolean; scopes: string[]; events: string[]; rate_limit: number; keys: Key[]; webhooks: Endpoint[] }

const { data, refresh, error: loadError } = await useAsyncData(`developers-${auth.company?.id}`, async () => (await api<Settings>('/developers')).data)
const errorOf = (e: unknown) => {
  const err = toApiError(e)
  return Object.values(err.errors).flat()[0] ?? err.message
}

/** A secret shown once, with a copy button. */
const revealed = ref<{ label: string; value: string } | null>(null)
const copied = ref(false)
async function copy(value: string) {
  await navigator.clipboard?.writeText(value).catch(() => null)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}

// ── API keys ─────────────────────────────────────────────────────────────
const keyForm = reactive({ open: false, name: '', scopes: [] as string[], expires: '' as '' | '30' | '90' | '180' | '365', error: '', saving: false })
function openKey() {
  Object.assign(keyForm, { open: true, name: '', scopes: [], expires: '', error: '' })
}
async function createKey() {
  keyForm.saving = true
  keyForm.error = ''
  try {
    const res = await api<Key & { token: string }>('/developers/keys', { method: 'POST', body: { name: keyForm.name, scopes: keyForm.scopes, expires_in_days: keyForm.expires ? Number(keyForm.expires) : null } })
    revealed.value = { label: t('dev.keyShownOnce', { name: res.data.name }), value: res.data.token }
    keyForm.open = false
    refresh()
  } catch (e) {
    keyForm.error = errorOf(e)
  } finally {
    keyForm.saving = false
  }
}
async function revoke(k: Key) {
  if (!confirm(t('dev.revokeConfirm', { name: k.name }))) return
  await api(`/developers/keys/${k.id}`, { method: 'DELETE' }).catch(() => null)
  refresh()
}

// ── Webhooks ─────────────────────────────────────────────────────────────
const hookForm = reactive({ open: false, url: 'https://', events: [] as string[], description: '', error: '', saving: false })
function openHook() {
  Object.assign(hookForm, { open: true, url: 'https://', events: [], description: '', error: '' })
}
async function createHook() {
  hookForm.saving = true
  hookForm.error = ''
  try {
    const res = await api<Endpoint & { secret: string }>('/developers/webhooks', { method: 'POST', body: { url: hookForm.url.trim(), events: hookForm.events, description: hookForm.description || null } })
    revealed.value = { label: t('dev.secretShownOnce', { url: res.data.url }), value: res.data.secret }
    hookForm.open = false
    refresh()
  } catch (e) {
    hookForm.error = errorOf(e)
  } finally {
    hookForm.saving = false
  }
}

const busy = ref<string | null>(null)
const notice = ref<Record<string, string>>({})
const deliveries = ref<Record<string, Delivery[]>>({})
async function act(e: Endpoint, what: 'test' | 'rotate' | 'toggle' | 'delete') {
  if (what === 'delete' && !confirm(t('dev.deleteHookConfirm', { url: e.url }))) return
  if (what === 'rotate' && !confirm(t('dev.rotateConfirm'))) return
  busy.value = `${e.id}-${what}`
  delete notice.value[e.id]
  try {
    if (what === 'test') {
      const res = await api<Delivery>(`/developers/webhooks/${e.id}/test`, { method: 'POST' })
      notice.value[e.id] = res.data.status === 'succeeded' ? t('dev.testOk', { code: res.data.response_status ?? '' }) : t('dev.testFailed', { error: res.data.error ?? '' })
      if (deliveries.value[e.id]) await loadDeliveries(e)
    } else if (what === 'rotate') {
      const res = await api<Endpoint & { secret: string }>(`/developers/webhooks/${e.id}/rotate`, { method: 'POST' })
      revealed.value = { label: t('dev.secretShownOnce', { url: e.url }), value: res.data.secret }
    } else if (what === 'toggle') {
      await api(`/developers/webhooks/${e.id}`, { method: 'PUT', body: { active: !e.active } })
    } else {
      await api(`/developers/webhooks/${e.id}`, { method: 'DELETE' })
    }
    await refresh()
  } catch (err) {
    notice.value[e.id] = errorOf(err)
  } finally {
    busy.value = null
  }
}
async function loadDeliveries(e: Endpoint) {
  deliveries.value[e.id] = (await api<Delivery[]>(`/developers/webhooks/${e.id}/deliveries`)).data
}
function toggleDeliveries(e: Endpoint) {
  if (deliveries.value[e.id]) delete deliveries.value[e.id]
  else loadDeliveries(e)
}
async function retry(e: Endpoint, d: Delivery) {
  busy.value = d.id
  try {
    await api(`/developers/webhooks/${e.id}/deliveries/${d.id}/retry`, { method: 'POST' })
  } catch (err) {
    notice.value[e.id] = errorOf(err)
  } finally {
    busy.value = null
    await loadDeliveries(e)
    refresh()
  }
}

const when = (iso: string | null) => (iso ? formatDate(iso, locale.value) : t('dev.never'))
const ids = { keyName: useId(), expires: useId(), url: useId(), desc: useId() }
</script>

<template>
  <div class="max-w-4xl space-y-6">
    <PageHeader :title="$t('dev.title')" :description="$t('dev.intro')">
      <template #actions><NuxtLink to="/developers" class="btn-secondary">{{ $t('dev.docs') }}</NuxtLink></template>
    </PageHeader>

    <p v-if="loadError" class="card text-sm text-slate-600">{{ $t('dev.noAccess') }}</p>

    <template v-else-if="data">
      <section v-if="!data.enabled" class="card text-sm">
        <h2 class="font-semibold">{{ $t('dev.offTitle') }}</h2>
        <p class="mt-1 text-slate-600">{{ $t('dev.offText') }}</p>
        <NuxtLink to="/supplier/billing" class="btn-secondary mt-3">{{ $t('dev.seePlans') }}</NuxtLink>
      </section>

      <div v-if="revealed" class="card space-y-2 border-warning/40 bg-warning-soft/40" role="alert">
        <p class="text-sm font-medium">{{ revealed.label }}</p>
        <div class="flex items-center gap-2">
          <code class="min-w-0 flex-1 truncate rounded-lg bg-white px-3 py-2 font-mono text-sm" dir="ltr" data-testid="revealed-secret">{{ revealed.value }}</code>
          <button type="button" class="btn-secondary" @click="copy(revealed.value)"><Copy class="size-4" aria-hidden="true" />{{ copied ? $t('dev.copied') : $t('dev.copy') }}</button>
        </div>
        <button type="button" class="btn-ghost text-sm" @click="revealed = null">{{ $t('dev.savedIt') }}</button>
      </div>

      <!-- API keys -->
      <section class="card space-y-4" :aria-label="$t('dev.keys')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 font-semibold"><KeyRound class="size-4" aria-hidden="true" />{{ $t('dev.keys') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('dev.keysHint', { n: data.rate_limit }) }}</p>
          </div>
          <button v-if="data.enabled && !keyForm.open" type="button" class="btn-primary" @click="openKey"><Plus class="size-4" aria-hidden="true" />{{ $t('dev.newKey') }}</button>
        </div>

        <form v-if="keyForm.open" class="space-y-3 rounded-xl border border-slate-200 p-4" @submit.prevent="createKey">
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label class="label" :for="ids.keyName">{{ $t('dev.keyName') }}</label><input :id="ids.keyName" v-model="keyForm.name" class="input" maxlength="80" required :placeholder="$t('dev.keyNamePlaceholder')"></div>
            <div>
              <label class="label" :for="ids.expires">{{ $t('dev.expires') }}</label>
              <select :id="ids.expires" v-model="keyForm.expires" class="input">
                <option value="">{{ $t('dev.noExpiry') }}</option>
                <option v-for="d in ['30', '90', '180', '365']" :key="d" :value="d">{{ $t('dev.days', { n: d }) }}</option>
              </select>
            </div>
          </div>
          <fieldset>
            <legend class="label">{{ $t('dev.scopes') }}</legend>
            <div class="grid gap-2 sm:grid-cols-2">
              <label v-for="s in data.scopes" :key="s" class="flex items-start gap-2 text-sm">
                <input v-model="keyForm.scopes" type="checkbox" :value="s" class="mt-0.5">
                <span><code class="font-mono" dir="ltr">{{ s }}</code><span class="block text-xs text-slate-500">{{ $t(`dev.scope.${s.replace(':', '_')}`) }}</span></span>
              </label>
            </div>
          </fieldset>
          <p v-if="keyForm.error" class="field-error" role="alert">{{ keyForm.error }}</p>
          <div class="flex gap-2">
            <button type="submit" class="btn-primary" :disabled="keyForm.saving || !keyForm.name.trim() || !keyForm.scopes.length">{{ $t('dev.createKey') }}</button>
            <button type="button" class="btn-ghost" @click="keyForm.open = false">{{ $t('common.cancel') }}</button>
          </div>
        </form>

        <ul v-if="data.keys.length" class="divide-y divide-slate-100">
          <li v-for="k in data.keys" :key="k.id" class="flex flex-wrap items-center gap-3 py-3 text-sm" :class="{ 'opacity-60': k.status !== 'active' }">
            <div class="min-w-0 flex-1">
              <p class="font-medium">{{ k.name }} <code class="ms-1 font-mono text-xs text-slate-500" dir="ltr">{{ k.prefix }}…</code></p>
              <p class="text-xs text-slate-500" dir="ltr">{{ k.scopes.join(' · ') }}</p>
              <p class="text-xs text-slate-500">{{ $t('dev.keyMeta', { by: k.created_by ?? '—', used: when(k.last_used_at) }) }}<template v-if="k.expires_at"> · {{ $t('dev.expiresOn', { date: formatDate(k.expires_at, locale) }) }}</template></p>
            </div>
            <StatusPill :status="k.status === 'active' ? 'active' : 'cancelled'" :label="$t(`dev.keyStatus.${k.status}`)" />
            <button v-if="k.status === 'active'" type="button" class="btn-ghost text-danger" :aria-label="$t('dev.revoke', { name: k.name })" @click="revoke(k)"><Trash2 class="size-4" aria-hidden="true" />{{ $t('dev.revokeShort') }}</button>
          </li>
        </ul>
        <p v-else class="text-sm text-slate-500">{{ $t('dev.noKeys') }}</p>
      </section>

      <!-- Webhooks -->
      <section class="card space-y-4" :aria-label="$t('dev.webhooks')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 font-semibold"><Webhook class="size-4" aria-hidden="true" />{{ $t('dev.webhooks') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('dev.webhooksHint') }}</p>
          </div>
          <button v-if="data.enabled && !hookForm.open" type="button" class="btn-primary" @click="openHook"><Plus class="size-4" aria-hidden="true" />{{ $t('dev.newHook') }}</button>
        </div>

        <form v-if="hookForm.open" class="space-y-3 rounded-xl border border-slate-200 p-4" @submit.prevent="createHook">
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label class="label" :for="ids.url">{{ $t('dev.url') }}</label><input :id="ids.url" v-model="hookForm.url" type="url" class="input" maxlength="500" required dir="ltr"></div>
            <div><label class="label" :for="ids.desc">{{ $t('dev.description') }}</label><input :id="ids.desc" v-model="hookForm.description" class="input" maxlength="120"></div>
          </div>
          <fieldset>
            <legend class="label">{{ $t('dev.events') }}</legend>
            <div class="grid gap-2 sm:grid-cols-2">
              <label v-for="ev in data.events" :key="ev" class="flex items-start gap-2 text-sm">
                <input v-model="hookForm.events" type="checkbox" :value="ev" class="mt-0.5">
                <span><code class="font-mono" dir="ltr">{{ ev }}</code><span class="block text-xs text-slate-500">{{ $t(`dev.event.${ev.replace('.', '_')}`) }}</span></span>
              </label>
            </div>
          </fieldset>
          <p v-if="hookForm.error" class="field-error" role="alert">{{ hookForm.error }}</p>
          <div class="flex gap-2">
            <button type="submit" class="btn-primary" :disabled="hookForm.saving || !hookForm.events.length">{{ $t('dev.addHook') }}</button>
            <button type="button" class="btn-ghost" @click="hookForm.open = false">{{ $t('common.cancel') }}</button>
          </div>
        </form>

        <div v-for="e in data.webhooks" :key="e.id" class="space-y-2 rounded-xl border border-slate-200 p-4 text-sm" :data-testid="`hook-${e.id}`">
          <div class="flex flex-wrap items-start gap-3">
            <div class="min-w-0 flex-1">
              <p class="truncate font-mono font-medium" dir="ltr">{{ e.url }}</p>
              <p v-if="e.description" class="text-slate-600">{{ e.description }}</p>
              <p class="text-xs text-slate-500" dir="ltr">{{ e.events.join(' · ') }}</p>
              <p class="text-xs text-slate-500">{{ $t('dev.hookMeta', { ok: when(e.last_success_at), fail: when(e.last_failure_at) }) }}</p>
              <p v-if="e.disabled_reason" class="text-xs text-danger">{{ e.disabled_reason }}</p>
            </div>
            <StatusPill :status="e.active ? 'active' : 'paused'" :label="e.active ? $t('dev.on') : $t('dev.paused')" />
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-secondary" :disabled="!!busy" @click="act(e, 'test')"><Send class="size-4" aria-hidden="true" />{{ $t('dev.sendTest') }}</button>
            <button type="button" class="btn-ghost" :disabled="!!busy" @click="toggleDeliveries(e)">{{ deliveries[e.id] ? $t('dev.hideDeliveries') : $t('dev.showDeliveries') }}</button>
            <button type="button" class="btn-ghost" :disabled="!!busy" @click="act(e, 'toggle')">{{ e.active ? $t('dev.pause') : $t('dev.resume') }}</button>
            <button type="button" class="btn-ghost" :disabled="!!busy" @click="act(e, 'rotate')"><RefreshCw class="size-4" aria-hidden="true" />{{ $t('dev.rotate') }}</button>
            <button type="button" class="btn-ghost text-danger" :disabled="!!busy" :aria-label="$t('dev.deleteHook', { url: e.url })" @click="act(e, 'delete')"><Trash2 class="size-4" aria-hidden="true" /></button>
          </div>
          <p v-if="notice[e.id]" class="text-sm" role="status">{{ notice[e.id] }}</p>

          <table v-if="deliveries[e.id]" class="w-full text-xs">
            <caption class="sr-only">{{ $t('dev.deliveries') }}</caption>
            <thead class="text-start text-slate-500">
              <tr><th class="py-1 text-start font-medium">{{ $t('dev.col.event') }}</th><th class="py-1 text-start font-medium">{{ $t('dev.col.status') }}</th><th class="py-1 text-start font-medium">{{ $t('dev.col.result') }}</th><th class="py-1 text-start font-medium">{{ $t('dev.col.when') }}</th><th /></tr>
            </thead>
            <tbody>
              <tr v-for="d in deliveries[e.id]" :key="d.id" class="border-t border-slate-100">
                <td class="py-1.5 font-mono" dir="ltr">{{ d.event }}</td>
                <td class="py-1.5"><StatusPill :status="d.status === 'succeeded' ? 'delivered' : d.status" :label="$t(`dev.deliveryStatus.${d.status}`)" /></td>
                <td class="py-1.5">{{ d.response_status ? `HTTP ${d.response_status}` : '' }} {{ d.error ?? '' }}<template v-if="d.status === 'pending' && d.next_attempt_at"> · {{ $t('dev.nextAttempt', { when: formatDate(d.next_attempt_at, locale) }) }}</template></td>
                <td class="py-1.5">{{ formatDate(d.created_at, locale) }} · {{ $t('dev.attempts', { n: d.attempts }, d.attempts) }}</td>
                <td class="py-1.5 text-end"><button v-if="d.status !== 'succeeded'" type="button" class="btn-ghost px-2 py-1" :disabled="!!busy" @click="retry(e, d)">{{ $t('dev.retry') }}</button></td>
              </tr>
              <tr v-if="!deliveries[e.id]?.length"><td colspan="5" class="py-2 text-slate-500">{{ $t('dev.noDeliveries') }}</td></tr>
            </tbody>
          </table>
        </div>
        <p v-if="!data.webhooks.length" class="text-sm text-slate-500">{{ $t('dev.noHooks') }}</p>
      </section>
    </template>
  </div>
</template>
