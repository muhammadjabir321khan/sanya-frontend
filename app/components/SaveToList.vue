<script setup lang="ts">
import { Check, ListPlus, Plus } from 'lucide-vue-next'
import type { PartsListDetail, PartsListSummary } from '~/types/api'

/** "Save to list" on a product: pick one of the garage's parts lists, or start a new one. */
const props = defineProps<{ listingId: string }>()
const { t } = useI18n()
const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const id = useId()

const open = ref(false)
const lists = ref<PartsListSummary[] | null>(null)
const newName = ref('')
const busy = ref(false)
const done = ref<{ name: string; id: string } | null>(null)
const failure = ref('')
const root = ref<HTMLElement>()

const allowed = computed(() => !auth.isLoggedIn || (auth.company?.capabilities?.can_buy && auth.can('orders.view')))

async function toggle() {
  if (!auth.isLoggedIn) return navigateTo({ path: '/login', query: { redirect: route.fullPath } })
  open.value = !open.value
  if (open.value && !lists.value) lists.value = (await api<PartsListSummary[]>('/parts-lists')).data
}

async function addTo(listId: string) {
  busy.value = true
  failure.value = ''
  try {
    const res = await api<PartsListDetail>(`/parts-lists/${listId}/items`, { method: 'POST', body: { listing_id: props.listingId, quantity: 1 } })
    done.value = { name: res.data.name, id: res.data.id }
    open.value = false
    lists.value = null
  } catch (e) {
    failure.value = toApiError(e).message
  } finally {
    busy.value = false
  }
}

async function createAndAdd() {
  const name = newName.value.trim()
  if (name.length < 2) return
  busy.value = true
  try {
    const res = await api<PartsListDetail>('/parts-lists', { method: 'POST', body: { name } })
    newName.value = ''
    await addTo(res.data.id)
  } catch (e) {
    failure.value = toApiError(e).message
    busy.value = false
  }
}

// Close when clicking elsewhere or pressing Escape.
function outside(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function esc(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
onMounted(() => { document.addEventListener('click', outside); document.addEventListener('keydown', esc) })
onBeforeUnmount(() => { document.removeEventListener('click', outside); document.removeEventListener('keydown', esc) })
</script>

<template>
  <div v-if="allowed" ref="root" class="relative">
    <button
      type="button"
      class="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
      :aria-expanded="open"
      :aria-controls="`${id}-menu`"
      @click="toggle"
    >
      <ListPlus class="size-4" /> {{ $t('saved.saveToList') }}
    </button>
    <p v-if="done" class="mt-2 flex items-center gap-1.5 text-sm text-success" role="status">
      <Check class="size-4" /> {{ $t('saved.addedTo', { name: done.name }) }}
      <NuxtLink :to="`/garage/lists/${done.id}`" class="font-semibold underline">{{ $t('saved.openList') }}</NuxtLink>
    </p>
    <div v-if="open" :id="`${id}-menu`" class="absolute inset-x-0 top-full z-30 mt-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
      <p class="px-2 py-1 text-xs font-semibold uppercase text-slate-400">{{ $t('saved.chooseList') }}</p>
      <p v-if="!lists" class="px-2 py-2 text-sm text-slate-500">{{ $t('common.loading') }}</p>
      <ul v-else class="max-h-56 overflow-y-auto">
        <li v-for="l in lists" :key="l.id">
          <button type="button" class="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-start text-sm hover:bg-slate-50" :disabled="busy" @click="addTo(l.id)">
            <span class="min-w-0">
              <span class="block truncate font-medium text-slate-900">{{ l.name }}</span>
              <span v-if="l.vehicle" class="block truncate text-xs text-slate-500">{{ l.vehicle.nickname || l.vehicle.title }}</span>
            </span>
            <span class="shrink-0 text-xs text-slate-400">{{ $t('saved.items', { n: l.item_count }, l.item_count) }}</span>
          </button>
        </li>
        <li v-if="!lists.length" class="px-2 py-1 text-sm text-slate-500">{{ $t('saved.noListsYet') }}</li>
      </ul>
      <form class="mt-1 flex gap-2 border-t border-slate-100 p-2" @submit.prevent="createAndAdd">
        <label class="sr-only" :for="`${id}-new`">{{ $t('saved.newListName') }}</label>
        <input :id="`${id}-new`" v-model="newName" class="input h-9 text-sm" maxlength="120" :placeholder="$t('saved.newListName')">
        <button class="btn-primary h-9 shrink-0 px-3 text-sm" :disabled="busy || newName.trim().length < 2"><Plus class="size-4" />{{ $t('saved.create') }}</button>
      </form>
      <p v-if="failure" class="px-2 pb-1 text-xs text-danger">{{ failure }}</p>
    </div>
  </div>
</template>
