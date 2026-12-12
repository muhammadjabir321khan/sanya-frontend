<script setup lang="ts">
import type { Part } from '~/types/api'

/** Type a name or part number, pick a catalogue part. */
const emit = defineEmits<{ select: [part: Part] }>()
const api = useApi()

const term = ref('')
const results = ref<Part[]>([])
const open = ref(false)
const loading = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0

watch(term, (v) => {
  clearTimeout(timer)
  if (v.trim().length < 3) {
    results.value = []
    return
  }
  timer = setTimeout(async () => {
    const mine = ++seq
    loading.value = true
    try {
      const res = await api<Part[]>('/parts', { company: false, query: { q: v.trim(), per_page: 8 } })
      if (mine === seq) {
        results.value = res.data
        open.value = true
      }
    } finally {
      if (mine === seq) loading.value = false
    }
  }, 300)
})

function pick(p: Part) {
  emit('select', p)
  open.value = false
  term.value = ''
}
</script>

<template>
  <div class="relative">
    <input
      v-model="term"
      type="search"
      class="input"
      :placeholder="$t('inventory.catalogueSearch')"
      :aria-label="$t('inventory.catalogueSearch')"
      autocomplete="off"
      @focus="open = results.length > 0"
      @keydown.esc="open = false"
    >
    <ul v-if="open" class="absolute inset-x-0 z-20 mt-1 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-surface shadow-lg">
      <li v-if="!results.length" class="px-3 py-2 text-sm text-slate-500">{{ loading ? $t('common.loading') : $t('inventory.catalogueNone') }}</li>
      <li v-for="p in results" :key="p.id">
        <button type="button" class="flex w-full items-center gap-3 px-3 py-2 text-start text-sm hover:bg-slate-50" @click="pick(p)">
          <span class="flex-1">{{ p.name }} <span class="text-xs text-slate-500">· {{ p.category?.name }}</span></span>
          <span class="font-mono text-xs" dir="ltr">{{ p.oem_number }}</span>
          <span v-if="p.brand" class="text-xs text-slate-500">{{ p.brand.name }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
