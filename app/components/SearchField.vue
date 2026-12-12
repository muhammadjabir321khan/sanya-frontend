<script setup lang="ts">
import { Search, X } from 'lucide-vue-next'

/** A search box for table toolbars, with an icon and a clear button. */
defineProps<{ placeholder: string }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <div class="relative w-full sm:w-72">
    <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
    <input v-model="model" type="search" class="input h-9 w-full ps-9 pe-8 [&::-webkit-search-cancel-button]:hidden" :placeholder="placeholder" :aria-label="placeholder">
    <button v-if="model" type="button" class="absolute end-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:text-slate-900" :aria-label="$t('common.clear')" @click="model = ''">
      <X class="size-3.5" aria-hidden="true" />
    </button>
  </div>
</template>
