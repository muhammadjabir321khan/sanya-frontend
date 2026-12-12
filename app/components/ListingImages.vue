<script setup lang="ts">
import type { ListingImage } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/** Upload, reorder (first photo is the cover) and remove a listing's photos. */
const props = defineProps<{ listingId: string; canManage: boolean; max?: number }>()
const images = defineModel<ListingImage[]>({ required: true })
const api = useApi()
const { t } = useI18n()

const uploading = ref(0)
const error = ref('')
const input = ref<HTMLInputElement | null>(null)
const limit = computed(() => props.max ?? 8)

async function upload(e: Event) {
  const files = Array.from((e.target as HTMLInputElement).files ?? [])
  error.value = ''
  for (const file of files.slice(0, limit.value - images.value.length)) {
    uploading.value++
    try {
      const body = new FormData()
      body.append('image', file)
      const res = await api<ListingImage>(`/inventory/${props.listingId}/images`, { method: 'POST', body })
      images.value = [...images.value, res.data]
    } catch (err) {
      error.value = (err as ApiError).first('image') ?? (err as ApiError).message
    } finally {
      uploading.value--
    }
  }
  if (input.value) input.value.value = ''
}

async function move(index: number, dir: -1 | 1) {
  const next = [...images.value]
  const [item] = next.splice(index, 1)
  next.splice(index + dir, 0, item!)
  const previous = images.value
  images.value = next
  try {
    await api(`/inventory/${props.listingId}/images/order`, { method: 'PUT', body: { ids: next.map((i) => i.id) } })
  } catch {
    images.value = previous
  }
}

async function remove(img: ListingImage) {
  if (!confirm(t('inventory.confirmRemovePhoto'))) return
  await api(`/inventory/${props.listingId}/images/${img.id}`, { method: 'DELETE' })
  images.value = images.value.filter((i) => i.id !== img.id)
}
</script>

<template>
  <div>
    <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <li v-for="(img, i) in images" :key="img.id" class="group relative overflow-hidden rounded-lg border border-slate-200">
        <img :src="img.thumb_url" alt="" class="aspect-square w-full object-cover" loading="lazy">
        <span v-if="i === 0" class="absolute start-1 top-1 rounded bg-brand-600 px-1.5 py-0.5 text-xs text-white">{{ $t('inventory.cover') }}</span>
        <div v-if="canManage" class="flex justify-between bg-black/60 px-1 py-1 text-xs text-white">
          <span class="flex gap-1">
            <button type="button" class="rounded px-1 hover:bg-slate-100 disabled:opacity-30" :disabled="i === 0" :aria-label="$t('inventory.moveEarlier')" @click="move(i, -1)">‹</button>
            <button type="button" class="rounded px-1 hover:bg-slate-100 disabled:opacity-30" :disabled="i === images.length - 1" :aria-label="$t('inventory.moveLater')" @click="move(i, 1)">›</button>
          </span>
          <button type="button" class="text-danger hover:underline" @click="remove(img)">{{ $t('common.remove') }}</button>
        </div>
      </li>
      <li v-if="canManage && images.length < limit">
        <label class="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-sm text-slate-500 hover:border-brand-600 hover:text-brand-600">
          <span class="text-2xl">+</span>
          {{ uploading ? $t('common.loading') : $t('inventory.addPhotos') }}
          <input ref="input" type="file" accept="image/jpeg,image/png,image/webp" multiple class="sr-only" :disabled="uploading > 0" @change="upload">
        </label>
      </li>
    </ul>
    <p class="mt-2 text-xs text-slate-500">{{ $t('inventory.photoHelp', { max: limit }) }}</p>
    <p v-if="error" class="field-error">{{ error }}</p>
  </div>
</template>
