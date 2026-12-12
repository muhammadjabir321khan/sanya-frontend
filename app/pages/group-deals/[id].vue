<script setup lang="ts">
import type { Branch, DeliveryMethod, GroupCommitment, GroupDeal } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

// One group deal (roadmap B6): progress, and joining, changing or leaving it until the deadline.
// Nothing is ordered or charged unless the target is reached; then it becomes a normal COD order.
const route = useRoute()
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()
const id = String(route.params.id)

const { data: deal, error: loadError, refresh } = await useAsyncData(`group-deal-${id}`, async () => (await api<GroupDeal>(`/group-deals/${id}`, { company: false })).data)
if (loadError.value || !deal.value) throw createError({ statusCode: 404, statusMessage: t('group.notFound'), fatal: true })
useSeoMeta({ title: () => `${t('group.title')}: ${deal.value?.listing?.title ?? ''}` })

const canJoin = computed(() => auth.isLoggedIn && !!auth.company?.capabilities.can_buy && auth.can('orders.create'))
const { data: mine, refresh: refreshMine } = await useAsyncData(
  () => `group-commitment-${id}-${auth.company?.id}`,
  async () => (canJoin.value ? (await api<GroupCommitment | null>(`/group-deals/${id}/commitment`)).data : null),
  { watch: [() => auth.company?.id] },
)
const { data: branches } = await useAsyncData('group-branches', async () => (canJoin.value ? (await api<Branch[]>('/branches').catch(() => ({ data: [] as Branch[] }))).data.filter((b) => b.is_active) : []), { default: () => [] as Branch[] })

const form = reactive({
  quantity: 1,
  delivery_method: 'pickup' as DeliveryMethod,
  branch_id: null as number | null,
  delivery_emirate: auth.company?.emirate ?? 'sharjah',
  delivery_address: '',
})
watchEffect(() => {
  const c = mine.value
  if (c && c.status === 'active') {
    form.quantity = c.quantity
    form.delivery_method = c.checkout.delivery_method
    form.branch_id = c.checkout.branch_id ?? null
    form.delivery_emirate = c.checkout.delivery_emirate ?? form.delivery_emirate
    form.delivery_address = c.checkout.delivery_address ?? ''
  } else if (branches.value.length && form.branch_id === null) {
    form.branch_id = branches.value[0]!.id
  }
})

const active = computed(() => mine.value?.status === 'active')
const open = computed(() => deal.value?.status === 'open' && new Date(deal.value.deadline).getTime() > Date.now())
const busy = ref(false)
const message = ref('')
const error = ref<ApiError | null>(null)

async function save() {
  busy.value = true
  message.value = ''
  error.value = null
  try {
    const delivery = form.delivery_method === 'delivery'
    const res = await api<{ offer: GroupDeal; commitment: GroupCommitment }>(`/group-deals/${id}/commitment`, {
      method: 'PUT',
      body: {
        quantity: form.quantity,
        delivery_method: form.delivery_method,
        branch_id: delivery ? form.branch_id ?? undefined : undefined,
        delivery_emirate: delivery && !form.branch_id ? form.delivery_emirate : undefined,
        delivery_address: delivery && !form.branch_id ? form.delivery_address : undefined,
      },
    })
    deal.value = res.data.offer
    mine.value = res.data.commitment
    message.value = res.message
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

async function leave() {
  if (!confirm(t('group.confirmLeave'))) return
  error.value = null
  try {
    const res = await api<{ offer: GroupDeal }>(`/group-deals/${id}/commitment`, { method: 'DELETE' })
    deal.value = res.data.offer
    message.value = res.message
    await refreshMine()
  } catch (e) {
    error.value = e as ApiError
  }
}

const money = (v: number) => formatMoney(v, locale.value)
const when = (iso: string) => new Date(iso).toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' })
const firstError = computed(() => (error.value ? error.value.first(Object.keys(error.value.errors)[0] ?? '') ?? error.value.message : ''))
onMounted(() => refresh())
</script>

<template>
  <div v-if="deal" class="mx-auto max-w-5xl px-4 py-8">
    <NuxtLink to="/group-deals" class="text-sm text-brand-700 hover:underline">← {{ $t('group.title') }}</NuxtLink>
    <div class="mt-4 grid gap-6 md:grid-cols-5">
      <section class="space-y-4 md:col-span-3">
        <ListingCard v-if="deal.listing" :listing="deal.listing" />
        <p v-if="deal.note" class="pub-card text-sm text-slate-700">{{ deal.note }}</p>
        <div class="pub-card space-y-2 text-sm text-slate-600">
          <h2 class="font-semibold text-ink">{{ $t('group.howTitle') }}</h2>
          <p>{{ $t('group.how1') }}</p>
          <p>{{ $t('group.how2') }}</p>
          <p>{{ $t('group.how3') }}</p>
        </div>
      </section>

      <aside class="space-y-4 md:col-span-2">
        <section class="pub-card space-y-4">
          <div>
            <p class="text-sm text-slate-500">{{ deal.supplier?.name }}</p>
            <h1 class="text-xl font-semibold text-ink">{{ deal.listing?.title }}</h1>
          </div>
          <p class="tabular-nums" dir="ltr">
            <span class="text-3xl font-semibold text-ink">{{ money(deal.deal_price) }}</span>
            <span class="ms-2 text-slate-400 line-through">{{ money(deal.regular_price) }}</span>
          </p>
          <p class="text-sm text-slate-600">{{ $t('group.ifReached', { pct: deal.saving_pct }) }}</p>
          <GroupDealProgress :deal="deal" />
          <p class="text-xs text-slate-500">{{ $t('group.deadline', { date: when(deal.deadline) }) }}<template v-if="deal.max_per_buyer"> · {{ $t('group.maxPer', { n: deal.max_per_buyer }) }}</template></p>

          <p v-if="deal.status === 'reached'" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{{ $t('group.statusReached') }}</p>
          <p v-else-if="deal.status === 'failed'" class="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">{{ $t('group.statusFailed') }}</p>
          <p v-else-if="deal.status === 'cancelled'" class="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">{{ $t('group.statusCancelled') }}<template v-if="deal.cancel_reason">: {{ deal.cancel_reason }}</template></p>
          <p v-else-if="!open" class="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">{{ $t('group.statusClosing') }}</p>
        </section>

        <section v-if="mine && mine.status !== 'active' && mine.status !== 'withdrawn'" class="pub-card space-y-1 text-sm" data-testid="group-result">
          <p v-if="mine.status === 'ordered' && mine.order">{{ $t('group.ordered') }} <NuxtLink :to="`/garage/orders/${mine.order.id}`" class="font-medium text-brand-700 hover:underline">{{ mine.order.number }}</NuxtLink></p>
          <p v-else-if="mine.status === 'failed'" class="text-danger">{{ $t('group.orderFailed', { reason: mine.failure_reason ?? '' }) }}</p>
          <p v-else-if="mine.status === 'lapsed'" class="text-slate-600">{{ $t('group.lapsed') }}</p>
        </section>

        <section v-if="open" class="pub-card space-y-3">
          <template v-if="!auth.isLoggedIn">
            <p class="text-sm text-slate-600">{{ $t('group.signInToJoin') }}</p>
            <NuxtLink :to="{ path: '/login', query: { redirect: route.fullPath } }" class="btn-primary">{{ $t('nav.login') }}</NuxtLink>
          </template>
          <p v-else-if="!canJoin" class="text-sm text-slate-600">{{ $t('group.cannotJoin') }}</p>
          <form v-else class="space-y-3" @submit.prevent="save">
            <h2 class="font-semibold text-ink">{{ active ? $t('group.yourCommitment') : $t('group.join') }}</h2>
            <p v-if="message" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{{ message }}</p>
            <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ firstError }}</p>
            <div>
              <label class="label" for="gd-qty">{{ $t('group.quantity') }}</label>
              <input id="gd-qty" v-model.number="form.quantity" type="number" min="1" :max="deal.max_per_buyer ?? undefined" class="input w-32" required>
              <p class="mt-1 text-xs text-slate-500 tabular-nums" dir="ltr">{{ money(form.quantity * deal.deal_price) }}</p>
            </div>
            <fieldset class="space-y-2">
              <legend class="label">{{ $t('checkout.howToReceive') }}</legend>
              <label v-for="m in (['pickup', 'delivery'] as const)" :key="m" class="flex items-center gap-2 text-sm">
                <input v-model="form.delivery_method" type="radio" :value="m"> {{ $t(`checkout.${m}`) }}
              </label>
            </fieldset>
            <template v-if="form.delivery_method === 'delivery'">
              <div v-if="branches.length">
                <label class="label" for="gd-branch">{{ $t('checkout.useBranch') }}</label>
                <select id="gd-branch" v-model="form.branch_id" class="input">
                  <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
                  <option :value="null">{{ $t('checkout.otherAddress') }}</option>
                </select>
              </div>
              <template v-if="!form.branch_id">
                <div>
                  <label class="label" for="gd-emirate">{{ $t('checkout.emirate') }}</label>
                  <select id="gd-emirate" v-model="form.delivery_emirate" class="input">
                    <option v-for="e in EMIRATES" :key="e" :value="e">{{ $t(`emirates.${e}`) }}</option>
                  </select>
                </div>
                <div>
                  <label class="label" for="gd-address">{{ $t('checkout.addressLine') }}</label>
                  <textarea id="gd-address" v-model="form.delivery_address" class="input" rows="2" maxlength="500" required />
                </div>
              </template>
            </template>
            <p class="text-xs text-slate-500">{{ $t('group.noCharge') }}</p>
            <div class="flex flex-wrap gap-2">
              <button type="submit" class="btn-primary" :disabled="busy">{{ active ? $t('group.update') : $t('group.joinButton') }}</button>
              <button v-if="active" type="button" class="btn-ghost text-danger" @click="leave">{{ $t('group.leave') }}</button>
            </div>
          </form>
        </section>
      </aside>
    </div>
  </div>
</template>
