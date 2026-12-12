<script setup lang="ts">
import type { BusinessType, Company } from '~/types/api'
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'auth', middleware: 'auth' })
const { t } = useI18n()
useSeoMeta({ title: () => t('onboarding.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()

const types: BusinessType[] = ['garage', 'supplier', 'wholesaler', 'used_parts_dealer', 'fleet_operator', 'delivery_company']
const areas = ['industrial_area_1', 'industrial_area_2', 'industrial_area_3', 'industrial_area_4', 'industrial_area_6', 'industrial_area_8', 'al_sajaa']

const form = reactive({
  name: '',
  business_type: 'garage' as BusinessType,
  trade_licence_number: '',
  emirate: 'sharjah',
  area: 'industrial_area_1',
  whatsapp: auth.user?.phone ?? '',
})
const error = ref<ApiError | null>(null)
const busy = ref(false)

async function submit() {
  busy.value = true
  error.value = null
  try {
    const res = await api<Company>('/companies', { method: 'POST', body: form, company: false })
    auth.addCompany(res.data)
    await navigateTo(auth.homePath)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <form class="glass-panel space-y-4 rounded-[28px] p-7 sm:p-9" @submit.prevent="submit">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">{{ $t('onboarding.title') }}</h1>
        <p class="mt-1 text-sm text-slate-600">{{ $t('onboarding.sub') }}</p>
      </div>
      <p v-if="error && error.status !== 422" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ error.message }}</p>

      <div>
        <label class="label" for="name">{{ $t('onboarding.companyName') }}</label>
        <input id="name" v-model="form.name" class="input" required>
        <p v-if="error?.first('name')" class="field-error">{{ error.first('name') }}</p>
      </div>

      <fieldset>
        <legend class="label">{{ $t('onboarding.businessType') }}</legend>
        <div class="grid gap-2 sm:grid-cols-2">
          <label
            v-for="ty in types"
            :key="ty"
            class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            :class="form.business_type === ty ? 'border-brand-600 bg-brand-50' : 'border-slate-200'"
          >
            <input v-model="form.business_type" type="radio" :value="ty" class="accent-brand-600">
            {{ $t(`businessType.${ty}`) }}
          </label>
        </div>
      </fieldset>

      <div>
        <label class="label" for="licence">{{ $t('onboarding.tradeLicence') }}</label>
        <input id="licence" v-model="form.trade_licence_number" class="input">
      </div>

      <div>
        <label class="label" for="area">{{ $t('onboarding.area') }}</label>
        <select id="area" v-model="form.area" class="input">
          <option v-for="a in areas" :key="a" :value="a">{{ $t(`area.${a}`) }}</option>
        </select>
      </div>

      <div>
        <label class="label" for="whatsapp">{{ $t('onboarding.whatsapp') }}</label>
        <input id="whatsapp" v-model="form.whatsapp" type="tel" dir="ltr" class="input">
      </div>

      <button class="btn-primary w-full" :disabled="busy">{{ $t('onboarding.submit') }}</button>
    </form>
  </div>
</template>
