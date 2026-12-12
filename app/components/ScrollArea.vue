<script setup lang="ts">
import { OverlayScrollbarsComponent } from 'overlayscrollbars-vue'
import type { PartialOptions } from 'overlayscrollbars'

/**
 * A scroll container with thin overlay scrollbars (OverlayScrollbars) instead of the browser's.
 * They only appear while scrolling or hovering, take no layout space, and follow the text
 * direction. `axis` picks which way the content may scroll.
 */
const props = withDefaults(defineProps<{ axis?: 'y' | 'x' | 'both' }>(), { axis: 'y' })
const options = computed<PartialOptions>(() => ({
  overflow: { x: props.axis === 'y' ? 'hidden' : 'scroll', y: props.axis === 'x' ? 'hidden' : 'scroll' },
  scrollbars: { theme: 'os-theme-sp', autoHide: 'leave', autoHideDelay: 600, clickScroll: true },
}))
</script>

<template>
  <OverlayScrollbarsComponent :options="options" defer>
    <slot />
  </OverlayScrollbarsComponent>
</template>
