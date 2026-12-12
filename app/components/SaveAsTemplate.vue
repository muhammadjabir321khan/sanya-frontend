<script setup lang="ts">
import { Repeat } from 'lucide-vue-next'
import type { RfqRepeat, RfqTemplate } from '~/types/api'

/**
 * Save a request as a template (roadmap A12): send the same parts again later, by hand or as a
 * draft made on a schedule. A template never sends a request by itself.
 */
const props = defineProps<{ rfqId: string; defaultName: string }>()
const api = useApi()
const uid = useId()

const open = ref(false)
const form = reactive({ name: props.defaultName.slice(0, 120), repeat: 'none' as RfqRepeat, next_run_on: '' })
const busy = ref(false)
const error = ref('')
const saved = ref<RfqTemplate | null>(null)
const today = new Date().toISOString().slice(0, 10)

async function save() {
  busy.value = true
  error.value = ''
  try {
    const res = await api<RfqTemplate>(`/rfqs/${props.rfqId}/template`, {
      method: 'POST',
      body: { name: form.name.trim(), repeat: form.repeat, next_run_on: form.repeat !== 'none' && form.next_run_on ? form.next_run_on : null },
    })
    saved.value = res.data
    open.value = false
  } catch (e) {
    const err = toApiError(e)
    error.value = Object.values(err.errors ?? {})[0]?.[0] ?? err.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="contents">
    <p v-if="saved" class="text-sm text-success" role="status">
      {{ $t('procure.tpl.saved', { name: saved.name }) }}
      <NuxtLink to="/garage/rfqs/templates" class="font-medium underline">{{ $t('procure.tpl.open') }}</NuxtLink>
    </p>
    <button v-else-if="!open" type="button" class="btn-ghost" @click="open = true">
      <Repeat class="size-4" aria-hidden="true" />{{ $t('procure.tpl.save') }}
    </button>
    <form v-if="open" class="card grid w-full gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end" @submit.prevent="save">
      <div>
        <label class="label" :for="`${uid}-name`">{{ $t('procure.tpl.name') }}</label>
        <input :id="`${uid}-name`" v-model="form.name" class="input" maxlength="120" required>
      </div>
      <div>
        <label class="label" :for="`${uid}-rep`">{{ $t('procure.tpl.repeat') }}</label>
        <select :id="`${uid}-rep`" v-model="form.repeat" class="input">
          <option v-for="r in (['none', 'weekly', 'fortnightly', 'monthly'] as const)" :key="r" :value="r">{{ $t(`procure.tpl.repeats.${r}`) }}</option>
        </select>
      </div>
      <div v-if="form.repeat !== 'none'">
        <label class="label" :for="`${uid}-first`">{{ $t('procure.tpl.firstOn') }}</label>
        <input :id="`${uid}-first`" v-model="form.next_run_on" type="date" class="input" :min="today">
      </div>
      <div class="flex gap-2">
        <button type="submit" class="btn-primary" :disabled="busy || form.name.trim().length < 2">{{ busy ? $t('common.loading') : $t('procure.tpl.saveShort') }}</button>
        <button type="button" class="btn-ghost" @click="open = false">{{ $t('common.cancel') }}</button>
      </div>
      <p class="text-xs text-slate-500 sm:col-span-4">{{ $t('procure.tpl.never') }}</p>
      <p v-if="error" class="field-error sm:col-span-4">{{ error }}</p>
    </form>
  </div>
</template>
