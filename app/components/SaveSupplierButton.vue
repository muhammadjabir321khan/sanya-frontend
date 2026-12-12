<script setup lang="ts">
import { Bookmark, BookmarkCheck } from 'lucide-vue-next'

/** Save a supplier for later (garages). Guests are sent to log in. */
const props = withDefaults(defineProps<{ slug: string; compact?: boolean }>(), { compact: false })
const saved = useSavedSuppliers()
const auth = useAuthStore()
const route = useRoute()
const busy = ref(false)
onMounted(() => saved.load())

const on = computed(() => saved.isSaved(props.slug))
async function click() {
  if (!auth.isLoggedIn) return navigateTo({ path: '/login', query: { redirect: route.fullPath } })
  busy.value = true
  try { await saved.toggle(props.slug) } finally { busy.value = false }
}
</script>

<template>
  <button
    v-if="!auth.isLoggedIn || saved.canSave.value"
    type="button"
    :disabled="busy"
    :aria-pressed="on"
    :title="on ? $t('saved.unsaveSupplier') : $t('saved.saveSupplier')"
    class="inline-flex items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition disabled:opacity-60"
    :class="[compact ? 'size-10' : 'px-4 py-2.5', on ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-700 hover:border-brand-300 hover:text-brand-700']"
    @click.prevent="click"
  >
    <component :is="on ? BookmarkCheck : Bookmark" class="size-4" :class="on ? 'fill-brand-600/20' : ''" />
    <span v-if="!compact">{{ on ? $t('saved.supplierSaved') : $t('saved.saveSupplier') }}</span>
    <span v-else class="sr-only">{{ on ? $t('saved.unsaveSupplier') : $t('saved.saveSupplier') }}</span>
  </button>
</template>
