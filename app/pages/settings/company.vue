<script setup lang="ts">
import type { Company, CompanyDocument } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', needsCompany: true })
const { t } = useI18n()
useSeoMeta({ title: () => t('company.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const company = computed(() => auth.company!)
const canEdit = computed(() => auth.can('company.update'))

// ---- Profile -------------------------------------------------------------
const areas = ['industrial_area_1', 'industrial_area_2', 'industrial_area_3', 'industrial_area_4', 'industrial_area_6', 'industrial_area_8', 'al_sajaa']
const profileFields = ['name', 'trade_licence_number', 'trade_licence_expiry', 'vat_number', 'email', 'phone', 'whatsapp', 'website', 'address', 'area', 'description', 'return_policy'] as const
type ProfileField = (typeof profileFields)[number]

const form = reactive({} as Record<ProfileField, string>)
const requirePo = ref(false)
function fillForm(c: Company) {
  for (const f of profileFields) form[f] = (c[f] as string | null) ?? ''
  requirePo.value = !!c.require_po_number
}
watch(company, (c) => c && fillForm(c), { immediate: true })

const profileError = ref<ApiError | null>(null)
const profileSaved = ref(false)
const savingProfile = ref(false)

async function saveProfile() {
  savingProfile.value = true
  profileError.value = null
  profileSaved.value = false
  try {
    // Send only filled fields; empty strings become null so optional fields can be cleared.
    const body: Record<string, unknown> = Object.fromEntries(profileFields.map((f) => [f, form[f]?.trim() || null]))
    if (company.value.capabilities?.can_buy) body.require_po_number = requirePo.value
    const res = await api<Company>(`/companies/${company.value.id}`, { method: 'PUT', body })
    auth.addCompany(res.data)
    profileSaved.value = true
  } catch (e) {
    profileError.value = e as ApiError
  } finally {
    savingProfile.value = false
  }
}

// ---- Documents -----------------------------------------------------------
const docTypes = ['trade_licence', 'vat_certificate', 'owner_emirates_id', 'other'] as const
const { data: documents, refresh: refreshDocs } = await useAsyncData(
  () => `company-docs-${company.value?.id}`,
  async () => (canEdit.value ? (await api<CompanyDocument[]>('/company/documents')).data : []),
  { default: () => [] as CompanyDocument[], watch: [company] },
)

const docType = ref<(typeof docTypes)[number]>('trade_licence')
const fileInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const docError = ref<ApiError | null>(null)

async function upload() {
  const file = fileInput.value?.files?.[0]
  if (!file) return
  uploading.value = true
  docError.value = null
  try {
    const body = new FormData()
    body.append('type', docType.value)
    body.append('file', file)
    await api('/company/documents', { method: 'POST', body })
    if (fileInput.value) fileInput.value.value = ''
    await refreshDocs()
  } catch (e) {
    docError.value = e as ApiError
  } finally {
    uploading.value = false
  }
}

async function removeDoc(doc: CompanyDocument) {
  try {
    await api(`/company/documents/${doc.id}`, { method: 'DELETE' })
    await refreshDocs()
  } catch (e) {
    docError.value = e as ApiError
  }
}

// ---- Submit for verification --------------------------------------------
const canSubmit = computed(() => ['pending', 'rejected'].includes(company.value.verification_status))
const submitError = ref<ApiError | null>(null)
const submitting = ref(false)
const submitMessage = ref('')

async function submitVerification() {
  submitting.value = true
  submitError.value = null
  try {
    const res = await api<Company>('/company/submit-verification', { method: 'POST' })
    auth.addCompany(res.data)
    submitMessage.value = res.message
  } catch (e) {
    submitError.value = e as ApiError
  } finally {
    submitting.value = false
  }
}

const statusClass: Record<string, string> = {
  pending: 'bg-warning-soft text-warning',
  approved: 'bg-success-soft text-success',
  rejected: 'bg-danger-soft text-danger',
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <h1 class="text-2xl font-semibold">{{ $t('company.title') }}</h1>

    <!-- Documents & verification first: it's what a new business must do next. -->
    <section v-if="canEdit" class="card space-y-4">
      <div>
        <h2 class="text-lg font-semibold">{{ $t('company.documents') }}</h2>
        <p class="mt-1 text-sm text-slate-600">{{ $t('company.documentsHint') }}</p>
      </div>

      <ul v-if="documents.length" class="divide-y rounded-lg border">
        <li v-for="d in documents" :key="d.id" class="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
          <span class="font-medium">{{ $t(`company.docTypes.${d.type}`) }}</span>
          <span class="truncate text-slate-500">{{ d.original_name }}</span>
          <span class="ms-auto rounded-full px-2 py-0.5 text-xs" :class="statusClass[d.status]">{{ $t(`company.docStatus.${d.status}`) }}</span>
          <button v-if="d.status !== 'approved'" type="button" class="text-xs text-danger hover:underline" @click="removeDoc(d)">
            {{ $t('common.delete') }}
          </button>
          <p v-if="d.review_notes" class="w-full text-xs text-danger">{{ d.review_notes }}</p>
        </li>
      </ul>

      <form class="flex flex-wrap items-end gap-3" @submit.prevent="upload">
        <div>
          <label class="label" for="doc-type">{{ $t('company.docType') }}</label>
          <select id="doc-type" v-model="docType" class="input">
            <option v-for="dt in docTypes" :key="dt" :value="dt">{{ $t(`company.docTypes.${dt}`) }}</option>
          </select>
        </div>
        <input ref="fileInput" type="file" accept=".pdf,.jpg,.jpeg,.png" class="text-sm" required>
        <button class="btn-primary" :disabled="uploading">{{ uploading ? $t('company.uploading') : $t('company.upload') }}</button>
      </form>
      <p v-if="docError" class="field-error">{{ docError.first('file') ?? docError.message }}</p>

      <div v-if="canSubmit" class="rounded-lg bg-slate-50 p-4">
        <p class="text-sm text-slate-600">{{ $t('company.submitHint') }}</p>
        <button type="button" class="btn-primary mt-3" :disabled="submitting" @click="submitVerification">{{ $t('company.submit') }}</button>
        <ul v-if="submitError" class="mt-2 space-y-1">
          <li v-for="(msgs, key) in submitError.errors" :key="key" class="field-error">{{ msgs[0] }}</li>
          <li v-if="!Object.keys(submitError.errors).length" class="field-error">{{ submitError.message }}</li>
        </ul>
      </div>
      <p v-if="submitMessage" class="text-sm text-success">{{ submitMessage }}</p>
    </section>

    <form class="card space-y-4" @submit.prevent="saveProfile">
      <h2 class="text-lg font-semibold">{{ $t('company.profile') }}</h2>
      <p v-if="!canEdit" class="text-sm text-slate-500">{{ $t('company.readOnly') }}</p>

      <fieldset :disabled="!canEdit" class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="label" for="name">{{ $t('onboarding.companyName') }}</label>
          <input id="name" v-model="form.name" class="input" required>
          <p v-if="profileError?.first('name')" class="field-error">{{ profileError.first('name') }}</p>
        </div>
        <div>
          <label class="label" for="tl">{{ $t('onboarding.tradeLicence') }}</label>
          <input id="tl" v-model="form.trade_licence_number" class="input" dir="ltr">
        </div>
        <div>
          <label class="label" for="tle">{{ $t('company.tradeLicenceExpiry') }}</label>
          <input id="tle" v-model="form.trade_licence_expiry" type="date" class="input">
          <p v-if="profileError?.first('trade_licence_expiry')" class="field-error">{{ profileError.first('trade_licence_expiry') }}</p>
        </div>
        <div>
          <label class="label" for="vat">{{ $t('company.vatNumber') }} <span class="font-normal text-slate-400">({{ $t('common.optional') }})</span></label>
          <input id="vat" v-model="form.vat_number" class="input" inputmode="numeric" dir="ltr" :placeholder="$t('company.vatHint')">
          <p v-if="profileError?.first('vat_number')" class="field-error">{{ profileError.first('vat_number') }}</p>
        </div>
        <div>
          <label class="label" for="area">{{ $t('onboarding.area') }}</label>
          <select id="area" v-model="form.area" class="input">
            <option v-for="a in areas" :key="a" :value="a">{{ $t(`area.${a}`) }}</option>
          </select>
        </div>
        <div>
          <label class="label" for="cphone">{{ $t('company.phone') }}</label>
          <input id="cphone" v-model="form.phone" type="tel" class="input" dir="ltr">
        </div>
        <div>
          <label class="label" for="wa">{{ $t('onboarding.whatsapp') }}</label>
          <input id="wa" v-model="form.whatsapp" type="tel" class="input" dir="ltr">
        </div>
        <div>
          <label class="label" for="cemail">{{ $t('company.email') }}</label>
          <input id="cemail" v-model="form.email" type="email" class="input" dir="ltr">
          <p v-if="profileError?.first('email')" class="field-error">{{ profileError.first('email') }}</p>
        </div>
        <div>
          <label class="label" for="web">{{ $t('company.website') }}</label>
          <input id="web" v-model="form.website" type="url" class="input" dir="ltr" placeholder="https://">
          <p v-if="profileError?.first('website')" class="field-error">{{ profileError.first('website') }}</p>
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="addr">{{ $t('company.address') }}</label>
          <input id="addr" v-model="form.address" class="input">
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="desc">{{ $t('company.description') }}</label>
          <textarea id="desc" v-model="form.description" rows="3" class="input" />
        </div>
        <div v-if="company.capabilities?.can_sell" class="sm:col-span-2">
          <label class="label" for="return-policy">{{ $t('company.returnPolicy') }}</label>
          <textarea id="return-policy" v-model="form.return_policy" rows="4" maxlength="2000" class="input" :placeholder="$t('company.returnPolicyHint')" />
          <p class="text-xs text-slate-500">{{ $t('company.returnPolicyHelp') }}</p>
          <p v-if="profileError?.first('return_policy')" class="field-error">{{ profileError.first('return_policy') }}</p>
        </div>
        <div v-if="company.capabilities?.can_buy" class="sm:col-span-2">
          <label class="flex items-start gap-2">
            <input v-model="requirePo" type="checkbox" class="mt-1 accent-brand-600">
            <span>
              <span class="font-medium">{{ $t('po.requireLabel') }}</span>
              <span class="block text-xs text-slate-500">{{ $t('po.requireHelp') }}</span>
            </span>
          </label>
        </div>
      </fieldset>

      <div v-if="canEdit" class="flex items-center gap-3">
        <button class="btn-primary" :disabled="savingProfile">{{ $t('common.save') }}</button>
        <span v-if="profileSaved" class="text-sm text-success">{{ $t('common.saved') }}</span>
        <span v-if="profileError && profileError.status !== 422" class="field-error">{{ profileError.message }}</span>
      </div>
    </form>

    <SupplierSpecializations v-if="company.capabilities.can_sell && canEdit" :can-edit="canEdit" />
  </div>
</template>
