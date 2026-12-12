<script setup lang="ts">
import { Eye, EyeOff, Lock } from 'lucide-vue-next'

/** Password field with a lock icon and a show/hide button. */
defineProps<{ id: string; autocomplete: string; invalid?: boolean }>()
const model = defineModel<string>({ required: true })
const shown = ref(false)
</script>

<template>
  <div class="relative">
    <Lock class="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
    <input
      :id="id"
      v-model="model"
      :type="shown ? 'text' : 'password'"
      class="input auth-input ps-10 pe-11"
      :autocomplete="autocomplete"
      :aria-invalid="invalid || undefined"
      required
    >
    <button
      type="button"
      class="absolute end-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
      :aria-label="shown ? $t('auth.hidePassword') : $t('auth.showPassword')"
      :aria-pressed="shown"
      @click="shown = !shown"
    >
      <EyeOff v-if="shown" class="size-4" aria-hidden="true" />
      <Eye v-else class="size-4" aria-hidden="true" />
    </button>
  </div>
</template>
