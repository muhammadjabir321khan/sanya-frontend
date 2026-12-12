<script setup lang="ts">
const { locale, locales, setLocale } = useI18n()
const other = computed(() => locales.value.find((l) => l.code !== locale.value))
</script>

<template>
  <button v-if="other" type="button" class="btn-ghost" @click="setLocale(other.code)">
    {{ other.name }}
  </button>
</template>
