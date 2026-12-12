<script setup lang="ts">
/** "Built by Apexaora Innovations" credit. `tone` picks the logo for the background it sits on;
 * `auto` follows the portal theme (colour logo on light, white logo inside `.glass`). */
withDefaults(defineProps<{ tone?: 'light' | 'dark' | 'auto' }>(), { tone: 'auto' })
</script>

<template>
  <a
    href="https://apexaorainnovations.com/"
    target="_blank"
    rel="noopener"
    class="inline-flex items-center gap-2 text-xs opacity-80 transition hover:opacity-100"
    :aria-label="$t('builtBy.aria')"
  >
    <span>{{ $t('builtBy.label') }}</span>
    <img v-if="tone !== 'dark'" src="/brand/apexaora-logo.png" alt="Apexaora Innovations" width="44" height="24" class="h-6 w-auto" :class="{ 'built-by-light': tone === 'auto' }">
    <img v-if="tone !== 'light'" src="/brand/apexaora-logo-white.png" alt="Apexaora Innovations" width="44" height="24" class="h-6 w-auto" :class="{ 'built-by-dark': tone === 'auto' }">
  </a>
</template>
