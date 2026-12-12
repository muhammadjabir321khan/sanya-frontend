<script setup lang="ts">
import type { VehicleScan } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/**
 * Upload the front (and optionally the back) of a UAE vehicle registration card (Mulkiya).
 * The API reads it with OCR and returns suggested values; the parent shows them in the
 * vehicle form for the user to check. Images are kept encrypted for 24 hours at most,
 * unless the user chooses to keep a copy with the vehicle.
 */
const emit = defineEmits<{ scanned: [scan: VehicleScan]; cancel: [] }>()
const api = useApi()
const { t } = useI18n()

const front = ref<File | null>(null)
const back = ref<File | null>(null)
const busy = ref(false)
const error = ref('')

const preview = (f: File | null) => (f && import.meta.client ? URL.createObjectURL(f) : null)
const frontUrl = computed(() => preview(front.value))
const backUrl = computed(() => preview(back.value))
watch(frontUrl, (_, old) => old && URL.revokeObjectURL(old))
watch(backUrl, (_, old) => old && URL.revokeObjectURL(old))

function pick(side: 'front' | 'back', e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0] ?? null
  if (side === 'front') front.value = file
  else back.value = file
  error.value = ''
}

async function scan() {
  if (!front.value) return
  busy.value = true
  error.value = ''
  try {
    const body = new FormData()
    body.append('images[]', front.value)
    if (back.value) body.append('images[]', back.value)
    const res = await api<VehicleScan>('/vehicles/scan', { method: 'POST', body })
    emit('scanned', res.data)
  } catch (e) {
    const err = e as ApiError
    const code = String(err.meta?.code ?? '')
    error.value = code === 'ocr_limit' ? t('vehicleScan.limit')
      : code === 'ocr_unavailable' ? t('vehicleScan.unavailable')
        : err.status === 429 ? t('vehicleScan.slowDown')
          : err.first('images') ?? err.first('images.0') ?? err.first('images.1') ?? (code ? t('vehicleScan.failed') : err.message)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-3 rounded-lg border border-brand-100 bg-brand-50/50 p-4">
    <div>
      <p class="font-medium">{{ $t('vehicleScan.title') }}</p>
      <p class="text-sm text-slate-600">{{ $t('vehicleScan.intro') }}</p>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <label v-for="side in (['front', 'back'] as const)" :key="side" class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-surface p-3 text-center text-sm hover:border-brand-400 focus-within:ring-2 focus-within:ring-brand-400">
        <img v-if="side === 'front' ? frontUrl : backUrl" :src="(side === 'front' ? frontUrl : backUrl)!" alt="" class="h-28 w-full rounded object-contain">
        <span class="font-medium">{{ $t(`vehicleScan.${side}`) }}</span>
        <span class="text-xs text-slate-500">
          {{ (side === 'front' ? front : back)?.name ?? (side === 'front' ? $t('vehicleScan.frontHelp') : $t('vehicleScan.backHelp')) }}
        </span>
        <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" class="sr-only" @change="pick(side, $event)">
      </label>
    </div>

    <p class="text-xs text-slate-500">{{ $t('vehicleScan.privacy') }}</p>
    <p v-if="error" class="field-error" role="alert">{{ error }}</p>

    <div class="flex gap-2">
      <button type="button" class="btn-primary" :disabled="!front || busy" @click="scan">
        {{ busy ? $t('vehicleScan.reading') : $t('vehicleScan.read') }}
      </button>
      <button type="button" class="btn-ghost" :disabled="busy" @click="emit('cancel')">{{ $t('vehicleScan.manual') }}</button>
    </div>
  </div>
</template>
