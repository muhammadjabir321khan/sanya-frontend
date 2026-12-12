<script setup lang="ts">
import type { Specializations } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/** Which RFQs a supplier wants: on/off, makes and part categories (feeds the matching engine). */
defineProps<{ canEdit: boolean }>()
const api = useApi()
const auth = useAuthStore()
const { makes, loadMakes } = useVehicleCatalogue()

const [{ data: spec }, { data: categories }] = await Promise.all([
  useAsyncData(() => `spec-${auth.company?.id}`, async () => (await api<Specializations>('/company/specializations')).data),
  usePartCategories(),
  loadMakes(),
])

const form = reactive({ accepts_rfqs: true, make_ids: [] as number[], category_ids: [] as number[] })
watch(spec, (s) => s && Object.assign(form, { accepts_rfqs: s.accepts_rfqs, make_ids: s.makes.map((m) => m.id), category_ids: s.categories.map((c) => c.id) }), { immediate: true })

const saving = ref(false)
const saved = ref(false)
const error = ref<ApiError | null>(null)
async function save() {
  saving.value = true
  saved.value = false
  error.value = null
  try {
    spec.value = (await api<Specializations>('/company/specializations', { method: 'PUT', body: form })).data
    saved.value = true
  } catch (e) {
    error.value = e as ApiError
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form id="rfq-preferences" class="card space-y-4" @submit.prevent="save">
    <div>
      <h2 class="font-semibold">{{ $t('quote.prefsTitle') }}</h2>
      <p class="text-sm text-slate-600">{{ $t('quote.prefsIntro') }}</p>
    </div>

    <label class="flex items-center gap-2">
      <input v-model="form.accepts_rfqs" type="checkbox" class="size-4 accent-brand-600" :disabled="!canEdit">
      <span>{{ $t('quote.acceptsRfqs') }}</span>
    </label>

    <fieldset :disabled="!canEdit || !form.accepts_rfqs">
      <legend class="label">{{ $t('quote.makes') }}</legend>
      <div class="flex flex-wrap gap-3">
        <label v-for="m in makes" :key="m.id" class="flex items-center gap-2 text-sm">
          <input v-model="form.make_ids" type="checkbox" :value="m.id" class="accent-brand-600">{{ m.name }}
        </label>
      </div>
      <p class="mt-1 text-xs text-slate-500">{{ $t('quote.makesHelp') }}</p>
    </fieldset>

    <fieldset :disabled="!canEdit || !form.accepts_rfqs">
      <legend class="label">{{ $t('quote.categories') }}</legend>
      <div class="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        <div v-for="c in categories" :key="c.id">
          <label class="flex items-center gap-2 text-sm font-medium">
            <input v-model="form.category_ids" type="checkbox" :value="c.id" class="accent-brand-600">{{ c.name }}
          </label>
          <div v-if="!form.category_ids.includes(c.id)" class="ms-6 flex flex-wrap gap-x-3">
            <label v-for="s in c.children" :key="s.id" class="flex items-center gap-1 text-xs text-slate-600">
              <input v-model="form.category_ids" type="checkbox" :value="s.id" class="accent-brand-600">{{ s.name }}
            </label>
          </div>
        </div>
      </div>
      <p class="mt-1 text-xs text-slate-500">{{ $t('quote.categoriesHelp') }}</p>
    </fieldset>

    <div v-if="canEdit" class="flex items-center gap-3">
      <button class="btn-primary" :disabled="saving">{{ $t('common.save') }}</button>
      <span v-if="saved" class="text-sm text-success">{{ $t('common.saved') }}</span>
      <span v-if="error" class="field-error">{{ Object.values(error.errors ?? {})[0]?.[0] ?? error.message }}</span>
    </div>
  </form>
</template>
