<script setup lang="ts">
import { dotClass, toneClass, toneOf, type Tone } from '~/utils/status'

/**
 * A status label. `solid` gives the bright filled pill (lime for in progress, green for done)
 * used in to-do lists; the default is a soft pill with a dot. Colour is never the only signal.
 */
const props = defineProps<{ status?: string; tone?: Tone; label: string; solid?: boolean }>()
const tone = computed<Tone>(() => props.tone ?? toneOf(props.status))
const solidClass: Record<Tone, string> = {
  success: 'bg-success-dot text-[#06281a]',
  warning: 'bg-accent text-accent-ink',
  danger: 'bg-danger-dot text-white',
  info: 'bg-info-dot text-white',
  neutral: 'bg-slate-200 text-slate-900',
}
</script>

<template>
  <span
    v-if="solid"
    class="inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap"
    :class="solidClass[tone]"
  >{{ label }}</span>
  <span
    v-else
    class="inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap"
    :class="toneClass[tone]"
  >
    <span class="size-1.5 rounded-full" :class="dotClass[tone]" aria-hidden="true" />{{ label }}
  </span>
</template>
