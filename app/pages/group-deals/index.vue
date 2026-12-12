<script setup lang="ts">
import { Users } from 'lucide-vue-next'
import type { GroupDeal } from '~/types/api'

// Group deals (roadmap B6): lower prices that unlock when enough garages join before the deadline.
const { t, locale } = useI18n()
const api = useApi()
useSeoMeta({ title: () => t('group.title'), description: () => t('group.intro') })

const { data: deals } = await useAsyncData('group-deals', async () => (await api<GroupDeal[]>('/group-deals', { company: false })).data, { default: () => [] as GroupDeal[] })
const money = (v: number) => formatMoney(v, locale.value)
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 py-8">
    <h1 class="text-3xl font-semibold tracking-tight text-ink">{{ $t('group.title') }}</h1>
    <p class="mt-2 max-w-3xl text-slate-600">{{ $t('group.intro') }}</p>

    <div v-if="!deals.length" class="pub-card mt-8 py-4">
      <EmptyState :icon="Users" :title="$t('group.none')" :description="$t('group.noneHint')" />
    </div>
    <ul v-else class="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      <li v-for="d in deals" :key="d.id">
        <NuxtLink :to="`/group-deals/${d.id}`" class="pub-card flex h-full flex-col gap-3 transition hover:shadow-lg">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-semibold text-ink">{{ d.listing?.title }}</p>
              <p class="text-sm text-slate-500">{{ d.supplier?.name }}</p>
            </div>
            <span class="shrink-0 rounded-full bg-ink px-2 py-0.5 text-xs font-semibold text-white tabular-nums">−{{ d.saving_pct }}%</span>
          </div>
          <p class="tabular-nums" dir="ltr">
            <span class="text-xl font-semibold text-ink">{{ money(d.deal_price) }}</span>
            <span class="ms-2 text-sm text-slate-400 line-through">{{ money(d.regular_price) }}</span>
          </p>
          <GroupDealProgress :deal="d" class="mt-auto" />
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
