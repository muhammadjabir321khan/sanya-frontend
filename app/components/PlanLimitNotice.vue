<script setup lang="ts">
import type { ApiError } from '~/utils/api-error'

// Shown next to a form error when the API refused an action because of the plan (HTTP 402).
const props = defineProps<{ error: ApiError | null | undefined }>()
const auth = useAuthStore()
const show = computed(() => props.error?.status === 402)
</script>

<template>
  <p v-if="show" class="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
    {{ $t('billing.limitHint') }}
    <NuxtLink v-if="auth.can('billing.manage')" to="/supplier/billing" class="font-medium underline">{{ $t('billing.seePlans') }}</NuxtLink>
    <span v-else>{{ $t('billing.askOwner') }}</span>
  </p>
</template>
