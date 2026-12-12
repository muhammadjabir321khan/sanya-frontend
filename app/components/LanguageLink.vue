<script setup lang="ts">
import { Languages } from 'lucide-vue-next'

/** Language switch for the dark announcement bar. */
const { locale, locales, setLocale } = useI18n()
const other = computed(() => locales.value.find((l) => l.code !== locale.value))
</script>

<template>
  <button v-if="other" type="button" class="inline-flex items-center gap-1 font-medium text-white hover:text-[#fdba74]" :lang="other.code" @click="setLocale(other.code)">
    <Languages class="size-3.5" aria-hidden="true" />{{ other.name }}
  </button>
</template>
