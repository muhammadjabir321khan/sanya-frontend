<script setup lang="ts">
const head = useLocaleHead()
</script>

<template>
  <Html :lang="head.htmlAttrs.lang" :dir="head.htmlAttrs.dir">
    <Body class="bg-slate-50 text-slate-900 antialiased">
      <NuxtRouteAnnouncer />
      <NuxtLoadingIndicator color="#1d4ed8" />
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
      <ConsentPrompt />
    </Body>
  </Html>
</template>
