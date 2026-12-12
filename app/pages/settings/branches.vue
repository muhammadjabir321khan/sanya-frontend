<script setup lang="ts">
import type { Branch } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', needsCompany: true })
const { t } = useI18n()
useSeoMeta({ title: () => t('branches.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const canManage = computed(() => auth.can('branches.manage'))
const areas = ['industrial_area_1', 'industrial_area_2', 'industrial_area_3', 'industrial_area_4', 'industrial_area_6', 'industrial_area_8', 'al_sajaa']

const { data: branches, refresh } = await useAsyncData(
  () => `branches-${auth.company?.id}`,
  async () => (await api<Branch[]>('/branches')).data,
  { default: () => [] as Branch[], watch: [() => auth.company?.id] },
)

const blank = () => ({ name: '', phone: '', address: '', area: 'industrial_area_1', delivery_areas: [] as string[], is_active: true })
const editingId = ref<number | 'new' | null>(null)
const form = reactive(blank())
const error = ref<ApiError | null>(null)
const saving = ref(false)

function startNew() {
  Object.assign(form, blank())
  editingId.value = 'new'
  error.value = null
}

function startEdit(b: Branch) {
  Object.assign(form, {
    name: b.name, phone: b.phone ?? '', address: b.address ?? '', area: b.area ?? 'industrial_area_1',
    delivery_areas: b.delivery_areas ?? [], is_active: b.is_active,
  })
  editingId.value = b.id
  error.value = null
}

async function save() {
  saving.value = true
  error.value = null
  try {
    const body = { ...form, phone: form.phone || null, address: form.address || null }
    if (editingId.value === 'new') await api('/branches', { method: 'POST', body })
    else await api(`/branches/${editingId.value}`, { method: 'PUT', body })
    editingId.value = null
    await refresh()
  } catch (e) {
    error.value = e as ApiError
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-semibold">{{ $t('branches.title') }}</h1>
      <button v-if="canManage && editingId === null" type="button" class="btn-primary" @click="startNew">{{ $t('branches.add') }}</button>
    </div>

    <form v-if="editingId !== null" class="card grid gap-4 sm:grid-cols-2" @submit.prevent="save">
      <div class="sm:col-span-2">
        <label class="label" for="bname">{{ $t('branches.name') }}</label>
        <input id="bname" v-model="form.name" class="input" required>
        <p v-if="error?.first('name')" class="field-error">{{ error.first('name') }}</p>
      </div>
      <div>
        <label class="label" for="barea">{{ $t('onboarding.area') }}</label>
        <select id="barea" v-model="form.area" class="input">
          <option v-for="a in areas" :key="a" :value="a">{{ $t(`area.${a}`) }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="bphone">{{ $t('branches.phone') }}</label>
        <input id="bphone" v-model="form.phone" type="tel" class="input" dir="ltr">
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="baddr">{{ $t('company.address') }}</label>
        <input id="baddr" v-model="form.address" class="input">
      </div>
      <fieldset class="sm:col-span-2">
        <legend class="label">{{ $t('branches.deliveryAreas') }}</legend>
        <div class="grid gap-1 sm:grid-cols-3">
          <label v-for="a in areas" :key="a" class="flex items-center gap-2 text-sm">
            <input v-model="form.delivery_areas" type="checkbox" :value="a" class="accent-brand-600">
            {{ $t(`area.${a}`) }}
          </label>
        </div>
      </fieldset>
      <label class="flex items-center gap-2 text-sm">
        <input v-model="form.is_active" type="checkbox" class="accent-brand-600"> {{ $t('branches.active') }}
      </label>
      <p v-if="error && error.status !== 422" class="field-error sm:col-span-2">{{ error.message }}</p>
      <PlanLimitNotice :error="error" class="sm:col-span-2" />
      <div class="flex gap-2 sm:col-span-2">
        <button class="btn-primary" :disabled="saving">{{ $t('common.save') }}</button>
        <button type="button" class="btn-ghost" @click="editingId = null">{{ $t('common.cancel') }}</button>
      </div>
    </form>

    <div v-if="!branches.length && editingId === null" class="card text-sm text-slate-600">{{ $t('branches.empty') }}</div>

    <ul v-else-if="branches.length" class="card divide-y p-0">
      <li v-for="b in branches" :key="b.id" class="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
        <div class="min-w-0 flex-1">
          <p class="font-medium">{{ b.name }}</p>
          <p class="text-xs text-slate-500">
            {{ b.area ? $t(`area.${b.area}`) : '' }}
            <template v-if="b.delivery_areas?.length"> · {{ $t('branches.deliveryAreas') }}: {{ b.delivery_areas.map((a) => $t(`area.${a}`)).join('، ') }}</template>
          </p>
        </div>
        <span class="rounded-full px-2 py-0.5 text-xs" :class="b.is_active ? 'bg-success-soft text-success' : 'bg-slate-200 text-slate-600'">
          {{ b.is_active ? $t('branches.active') : $t('branches.inactive') }}
        </span>
        <button v-if="canManage" type="button" class="text-brand-600 hover:underline" @click="startEdit(b)">{{ $t('common.edit') }}</button>
      </li>
    </ul>
  </div>
</template>
