<script setup lang="ts">
import type { Member, MemberRole, TeamPayload } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', needsCompany: true })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('team.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()

if (!auth.can('members.manage')) await navigateTo(auth.homePath)

const { data: team, refresh } = await useAsyncData(
  () => `team-${auth.company?.id}`,
  async () => (await api<TeamPayload>('/members')).data,
  { watch: [() => auth.company?.id] },
)

const permLabel = (p: string) => t(`team.perm.${p.replace('.', '_')}`)
const isOwner = computed(() => auth.can('*'))
const assignableRoles = computed(() => (team.value?.roles ?? []).filter((r) => isOwner.value || r.value !== 'manager'))
const myPermissions = computed(() => auth.company?.membership?.permissions ?? [])
const canGrant = (p: string) => myPermissions.value.includes('*') || myPermissions.value.includes(p)

// ---- Invite --------------------------------------------------------------
const invite = reactive({ contact: '', role: 'employee' as MemberRole, permissions: [] as string[] })
const inviteError = ref<ApiError | null>(null)
const inviting = ref(false)
const shareLink = ref('')
const copied = ref(false)

const defaultsFor = (role: MemberRole) => team.value?.roles.find((r) => r.value === role)?.default_permissions ?? []
const extraOptions = computed(() => (team.value?.permissions ?? []).filter((p) => !defaultsFor(invite.role).includes(p) && canGrant(p)))
watch(() => invite.role, () => (invite.permissions = []))

async function sendInvite() {
  inviting.value = true
  inviteError.value = null
  shareLink.value = ''
  const contact = invite.contact.trim()
  const isEmail = contact.includes('@')
  try {
    const res = await api<{ accept_url: string }>('/invitations', {
      method: 'POST',
      body: {
        [isEmail ? 'email' : 'phone']: isEmail ? contact : contact.replace(/[\s-]/g, ''),
        role: invite.role,
        permissions: invite.permissions,
      },
    })
    if (!isEmail) shareLink.value = res.data.accept_url
    invite.contact = ''
    invite.permissions = []
    await refresh()
  } catch (e) {
    inviteError.value = e as ApiError
  } finally {
    inviting.value = false
  }
}

async function copyLink() {
  await navigator.clipboard.writeText(shareLink.value)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}

// ---- Members -------------------------------------------------------------
const actionError = ref<ApiError | null>(null)
const editable = (m: Member) => m.role !== 'owner' && m.id !== auth.user?.id && (isOwner.value || m.role !== 'manager')

async function updateMember(m: Member, body: Record<string, unknown>) {
  actionError.value = null
  try {
    await api(`/members/${m.id}`, { method: 'PUT', body })
    await refresh()
  } catch (e) {
    actionError.value = e as ApiError
  }
}

async function removeMember(m: Member) {
  if (!confirm(t('team.confirmRemove', { name: m.name }))) return
  actionError.value = null
  try {
    await api(`/members/${m.id}`, { method: 'DELETE' })
    await refresh()
  } catch (e) {
    actionError.value = e as ApiError
  }
}

async function revoke(id: number) {
  await api(`/invitations/${id}`, { method: 'DELETE' })
  await refresh()
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(locale.value === 'ar' ? 'ar-AE' : 'en-AE', { dateStyle: 'medium' })
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <h1 class="text-2xl font-semibold">{{ $t('team.title') }}</h1>

    <form class="card space-y-4" @submit.prevent="sendInvite">
      <div>
        <h2 class="text-lg font-semibold">{{ $t('team.invite') }}</h2>
        <p class="mt-1 text-sm text-slate-600">{{ $t('team.inviteHint') }}</p>
      </div>
      <div class="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <label class="label" for="contact">{{ $t('team.emailOrPhone') }}</label>
          <input id="contact" v-model="invite.contact" class="input" dir="ltr" placeholder="name@example.com / +9715XXXXXXXX" required>
          <p v-if="inviteError?.first('email') || inviteError?.first('phone')" class="field-error">
            {{ inviteError.first('email') ?? inviteError.first('phone') }}
          </p>
        </div>
        <div>
          <label class="label" for="role">{{ $t('team.role') }}</label>
          <select id="role" v-model="invite.role" class="input">
            <option v-for="r in assignableRoles" :key="r.value" :value="r.value">{{ $t(`team.roles.${r.value}`) }}</option>
          </select>
        </div>
      </div>

      <fieldset v-if="extraOptions.length">
        <legend class="label">{{ $t('team.extraPermissions') }} <span class="font-normal text-slate-400">({{ $t('common.optional') }})</span></legend>
        <div class="grid gap-1 sm:grid-cols-2">
          <label v-for="p in extraOptions" :key="p" class="flex items-center gap-2 text-sm">
            <input v-model="invite.permissions" type="checkbox" :value="p" class="accent-brand-600">
            {{ permLabel(p) }}
          </label>
        </div>
      </fieldset>

      <p v-if="inviteError && inviteError.status !== 422" class="field-error">{{ inviteError.message }}</p>
      <PlanLimitNotice :error="inviteError" />
      <button class="btn-primary" :disabled="inviting">{{ $t('team.sendInvite') }}</button>

      <div v-if="shareLink" class="rounded-lg bg-success-soft p-3 text-sm text-success">
        <p>{{ $t('team.linkReady') }}</p>
        <div class="mt-2 flex gap-2">
          <input :value="shareLink" readonly class="input flex-1" dir="ltr" @focus="($event.target as HTMLInputElement).select()">
          <button type="button" class="btn-ghost" @click="copyLink">{{ copied ? $t('team.copied') : $t('team.copy') }}</button>
        </div>
      </div>
    </form>

    <section v-if="team?.invitations.length" class="card">
      <h2 class="text-lg font-semibold">{{ $t('team.pending') }}</h2>
      <ul class="mt-3 divide-y">
        <li v-for="inv in team.invitations" :key="inv.id" class="flex flex-wrap items-center gap-3 py-2 text-sm">
          <bdi dir="ltr" class="font-medium">{{ inv.email ?? inv.phone }}</bdi>
          <span class="text-slate-500">{{ $t(`team.roles.${inv.role}`) }}</span>
          <span class="text-xs text-slate-400">{{ $t('team.expires', { date: fmtDate(inv.expires_at) }) }}</span>
          <button type="button" class="ms-auto text-xs text-danger hover:underline" @click="revoke(inv.id)">{{ $t('common.cancel') }}</button>
        </li>
      </ul>
    </section>

    <section class="card">
      <h2 class="text-lg font-semibold">{{ $t('team.members') }}</h2>
      <p v-if="actionError" class="field-error mt-2">{{ actionError.message }}</p>
      <ul class="mt-3 divide-y">
        <li v-for="m in team?.members" :key="m.id" class="flex flex-wrap items-center gap-3 py-3 text-sm">
          <div class="min-w-0 flex-1">
            <p class="font-medium">
              {{ m.name }}
              <span v-if="m.id === auth.user?.id" class="text-xs text-slate-400">({{ $t('team.you') }})</span>
              <span v-if="m.status === 'suspended'" class="ms-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs">{{ $t('team.suspended') }}</span>
            </p>
            <p class="truncate text-xs text-slate-500" dir="ltr">{{ m.email }}<template v-if="m.phone"> · {{ m.phone }}</template></p>
          </div>

          <template v-if="editable(m)">
            <label v-if="!m.permissions.includes('orders.approve') && m.role !== 'driver'" class="flex items-center gap-1.5 text-xs text-slate-600">
              {{ $t('approval.limitLabel') }}
              <input
                class="input h-9 w-28 py-1 text-sm"
                type="number"
                min="0"
                step="1"
                inputmode="decimal"
                dir="ltr"
                :value="m.spending_limit ?? ''"
                :placeholder="$t('approval.noLimit')"
                :aria-label="$t('approval.limitFor', { name: m.name })"
                @change="updateMember(m, { spending_limit: ($event.target as HTMLInputElement).value === '' ? null : Number(($event.target as HTMLInputElement).value) })"
              >
            </label>
            <select class="input w-auto" :value="m.role" @change="updateMember(m, { role: ($event.target as HTMLSelectElement).value })">
              <option v-for="r in assignableRoles" :key="r.value" :value="r.value">{{ $t(`team.roles.${r.value}`) }}</option>
            </select>
            <button type="button" class="btn-ghost" @click="updateMember(m, { status: m.status === 'active' ? 'suspended' : 'active' })">
              {{ m.status === 'active' ? $t('team.suspend') : $t('team.activate') }}
            </button>
            <button type="button" class="text-xs text-danger hover:underline" @click="removeMember(m)">{{ $t('common.remove') }}</button>
          </template>
          <span v-else class="text-slate-500">{{ $t(`team.roles.${m.role}`) }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
