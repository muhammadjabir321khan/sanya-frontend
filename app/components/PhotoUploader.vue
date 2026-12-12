<script setup lang="ts">
import type { Photo } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/**
 * Private photo list with upload/remove (RFQ, RFQ item or quotation line). Photos are
 * served through short-lived signed URLs; `uploadPath` receives multipart "photo".
 */
const props = defineProps<{ uploadPath: string; deletePath?: (photo: Photo) => string; extra?: Record<string, string | number>; canManage: boolean; max: number; small?: boolean }>()
const photos = defineModel<Photo[]>({ required: true })
const emit = defineEmits<{ changed: [] }>()
const api = useApi()
const { t } = useI18n()

const uploading = ref(0)
const error = ref('')
const input = ref<HTMLInputElement | null>(null)

async function upload(e: Event) {
  const files = Array.from((e.target as HTMLInputElement).files ?? [])
  error.value = ''
  for (const file of files.slice(0, Math.max(0, props.max))) {
    uploading.value++
    try {
      const body = new FormData()
      body.append('photo', file)
      for (const [k, v] of Object.entries(props.extra ?? {})) body.append(k, String(v))
      const res = await api<Photo>(props.uploadPath, { method: 'POST', body })
      photos.value = [...photos.value, res.data]
      emit('changed')
    } catch (err) {
      error.value = (err as ApiError).first('photo') ?? (err as ApiError).message
      break
    } finally {
      uploading.value--
    }
  }
  if (input.value) input.value.value = ''
}

async function remove(photo: Photo) {
  if (!props.deletePath || !confirm(t('inventory.confirmRemovePhoto'))) return
  await api(props.deletePath(photo), { method: 'DELETE' })
  photos.value = photos.value.filter((p) => p.id !== photo.id)
  emit('changed')
}
</script>

<template>
  <div>
    <ul class="flex flex-wrap gap-2">
      <li v-for="p in photos" :key="p.id" class="relative">
        <a :href="p.url" target="_blank" rel="noopener">
          <img :src="p.thumb_url" alt="" :class="small ? 'size-14' : 'size-20'" class="rounded-md border border-slate-200 object-cover" loading="lazy">
        </a>
        <button
          v-if="canManage && deletePath"
          type="button"
          class="absolute -end-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-surface text-xs text-danger shadow ring-1 ring-slate-200"
          :aria-label="$t('common.remove')"
          @click="remove(p)"
        >
          ×
        </button>
      </li>
      <li v-if="canManage && max > 0">
        <label
          class="flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 text-center text-xs text-slate-500 hover:border-brand-600 hover:text-brand-600"
          :class="small ? 'size-14' : 'size-20'"
        >
          <span class="text-lg leading-none">+</span>
          {{ uploading ? '…' : $t('rfq.photo') }}
          <input ref="input" type="file" accept="image/jpeg,image/png,image/webp" multiple class="sr-only" :disabled="uploading > 0" @change="upload">
        </label>
      </li>
    </ul>
    <p v-if="error" class="field-error">{{ error }}</p>
  </div>
</template>
