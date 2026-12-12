<script setup lang="ts">
// Stars for a 1-5 rating: an input (radio group) with `editable` and v-model, otherwise a read-only display of `value`.
const props = withDefaults(defineProps<{ value?: number | null; editable?: boolean; size?: 'sm' | 'md'; label?: string }>(), { value: null, editable: false, size: 'sm', label: '' })
const model = defineModel<number | null>({ default: null })
const shown = computed<number>(() => Number((props.editable ? model.value : props.value) ?? 0))
const name = useId()
</script>

<template>
  <fieldset v-if="editable" class="inline-flex items-center gap-0.5" dir="ltr">
    <legend class="sr-only">{{ label }}</legend>
    <label v-for="n in 5" :key="n" class="cursor-pointer" :title="String(n)">
      <input v-model="model" type="radio" :name="name" :value="n" class="sr-only">
      <span :class="[n <= shown ? 'text-warning-dot' : 'text-slate-300', size === 'md' ? 'text-2xl' : 'text-lg']" aria-hidden="true">★</span>
      <span class="sr-only">{{ n }}</span>
    </label>
  </fieldset>
  <span v-else class="inline-flex items-center" dir="ltr" :aria-label="`${Number(shown).toFixed(1)} / 5`">
    <span v-for="n in 5" :key="n" :class="[n <= Math.round(shown) ? 'text-warning-dot' : 'text-slate-300', size === 'md' ? 'text-xl' : 'text-sm']" aria-hidden="true">★</span>
  </span>
</template>
