<script setup lang="ts">
import { ImagePlus, SendHorizontal, X } from 'lucide-vue-next'

/** Text box with photo attachments. Emits the message; the parent sends it and calls reset(). */
const props = withDefaults(defineProps<{ busy?: boolean; maxPhotos?: number; autofocus?: boolean }>(), { maxPhotos: 4 })
const emit = defineEmits<{ send: [body: string, photos: File[]] }>()

const body = ref('')
const photos = ref<{ file: File; url: string }[]>([])
const fileInput = ref<HTMLInputElement>()
const textarea = ref<HTMLTextAreaElement>()
const id = useId()

const canSend = computed(() => !props.busy && (body.value.trim().length > 0 || photos.value.length > 0))

function pick(e: Event) {
  const files = Array.from((e.target as HTMLInputElement).files ?? [])
  for (const file of files.slice(0, props.maxPhotos - photos.value.length)) photos.value.push({ file, url: URL.createObjectURL(file) })
  ;(e.target as HTMLInputElement).value = ''
}
function remove(i: number) {
  URL.revokeObjectURL(photos.value[i]!.url)
  photos.value.splice(i, 1)
}
function submit() {
  if (canSend.value) emit('send', body.value.trim(), photos.value.map((p) => p.file))
}
function reset() {
  photos.value.forEach((p) => URL.revokeObjectURL(p.url))
  photos.value = []
  body.value = ''
  nextTick(() => textarea.value?.focus())
}
onBeforeUnmount(() => photos.value.forEach((p) => URL.revokeObjectURL(p.url)))
onMounted(() => props.autofocus && textarea.value?.focus())
defineExpose({ reset })
</script>

<template>
  <form class="space-y-2" @submit.prevent="submit">
    <ul v-if="photos.length" class="flex flex-wrap gap-2">
      <li v-for="(p, i) in photos" :key="p.url" class="relative">
        <img :src="p.url" :alt="$t('messages.photo', { n: i + 1 })" class="size-16 rounded-lg border border-slate-200 object-cover">
        <button type="button" class="absolute -end-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-slate-950 text-accent-ink" :aria-label="$t('messages.removePhoto')" @click="remove(i)">
          <X class="size-3" />
        </button>
      </li>
    </ul>
    <div class="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 focus-within:border-brand-300 focus-within:ring-2 focus-within:ring-brand-100">
      <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" multiple class="sr-only" :id="`${id}-photos`" @change="pick">
      <label
        :for="`${id}-photos`"
        class="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        :class="photos.length >= maxPhotos ? 'pointer-events-none opacity-40' : ''"
        :title="$t('messages.maxPhotos', { n: maxPhotos })"
      >
        <ImagePlus class="size-5" />
        <span class="sr-only">{{ $t('messages.addPhotos') }}</span>
      </label>
      <label class="sr-only" :for="`${id}-body`">{{ $t('messages.placeholder') }}</label>
      <textarea
        :id="`${id}-body`"
        ref="textarea"
        v-model="body"
        rows="1"
        maxlength="2000"
        dir="auto"
        class="max-h-40 min-h-10 flex-1 resize-none border-0 bg-transparent px-1 py-2 text-sm text-slate-900 outline-none field-sizing-content placeholder:text-slate-400"
        :placeholder="$t('messages.placeholder')"
        @keydown.enter.ctrl.prevent="submit"
        @keydown.enter.meta.prevent="submit"
      />
      <button type="submit" class="btn-primary h-10 shrink-0 px-4" :disabled="!canSend">
        <SendHorizontal class="size-4 rtl:-scale-x-100" />
        <span class="hidden sm:inline">{{ busy ? $t('messages.sending') : $t('messages.send') }}</span>
      </button>
    </div>
    <p class="hidden text-xs text-slate-400 sm:block">{{ $t('messages.hint') }} · {{ $t('messages.maxPhotos', { n: maxPhotos }) }}</p>
  </form>
</template>
