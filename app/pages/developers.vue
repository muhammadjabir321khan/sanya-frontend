<script setup lang="ts">
/*
 * Developer documentation for the public API and webhooks (roadmap B9). Describes only what the
 * API does today; keys are made in Settings → Developers.
 */
const { t } = useI18n()
useSeoMeta({ title: () => t('devdocs.title'), description: () => t('devdocs.sub') })
const config = useRuntimeConfig()
const base = computed(() => `${String(config.public.apiBase).replace(/\/$/, '')}/ext`)

const sections = ['start', 'auth', 'limits', 'endpoints', 'webhooks', 'verify'] as const
const scopes = ['catalog:read', 'inventory:read', 'inventory:write', 'orders:read', 'rfqs:read']
const endpoints = [
  { m: 'GET', p: '/me', s: '—', k: 'me' },
  { m: 'GET', p: '/listings', s: 'inventory:read', k: 'listings' },
  { m: 'GET', p: '/listings/{id}', s: 'inventory:read', k: 'listing' },
  { m: 'PATCH', p: '/listings/{id}', s: 'inventory:write', k: 'updateListing' },
  { m: 'POST', p: '/listings/stock', s: 'inventory:write', k: 'bulkStock' },
  { m: 'GET', p: '/marketplace/listings', s: 'catalog:read', k: 'marketplace' },
  { m: 'GET', p: '/orders', s: 'orders:read', k: 'orders' },
  { m: 'GET', p: '/orders/{id}', s: 'orders:read', k: 'order' },
  { m: 'GET', p: '/rfqs', s: 'rfqs:read', k: 'rfqs' },
  { m: 'GET', p: '/rfqs/{id}', s: 'rfqs:read', k: 'rfq' },
]
const events = ['order.created', 'order.updated', 'rfq.received', 'quotation.received', 'quotation.decided', 'stock.changed']

const curl = computed(() => `curl ${base.value}/orders?side=supplier&updated_since=2027-01-01 \\
  -H "Authorization: Bearer sp_live_…" \\
  -H "Accept: application/json"`)
const stockExample = computed(() => `curl -X POST ${base.value}/listings/stock \\
  -H "Authorization: Bearer sp_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{"items":[{"sku":"BP-100","stock_qty":30},{"id":"9b1d…","stock_qty":0}]}'`)
const envelope = `{
  "success": true,
  "message": "OK",
  "data": [ … ],
  "meta": { "pagination": { "current_page": 1, "per_page": 50, "total": 120, "last_page": 3 } }
}`
const payload = `{
  "id": "5f0c2c1e-…",            // the delivery id: use it to ignore repeats
  "type": "order.updated",
  "created_at": "2027-01-18T09:30:00+04:00",
  "data": {
    "change": "confirmed",
    "order": { "id": "…", "number": "ORD-2027-000123", "side": "buyer", "status": "confirmed", "total": "380.00", "items": [ … ] }
  }
}`
const node = `import crypto from 'node:crypto'

// rawBody: the request body exactly as received (before JSON parsing)
function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(',').map((p) => p.split('=')))
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false // older than 5 minutes
  const expected = crypto.createHmac('sha256', secret).update(\`\${t}.\${rawBody}\`).digest('hex')
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1))
}`
const php = `function verify(string $rawBody, string $header, string $secret): bool
{
    parse_str(str_replace(',', '&', $header), $p); // t=…&v1=…
    if (abs(time() - (int) $p['t']) > 300) {
        return false; // older than 5 minutes
    }
    $expected = hash_hmac('sha256', $p['t'].'.'.$rawBody, $secret);

    return hash_equals($expected, $p['v1']);
}`
</script>

<template>
  <div class="bg-[#f6f7f9]">
    <PublicHero :title="$t('devdocs.title')" :sub="$t('devdocs.sub')" :eyebrow="$t('devdocs.eyebrow')">
      <nav class="flex flex-wrap gap-2 text-sm" :aria-label="$t('devdocs.title')">
        <a v-for="s in sections" :key="s" :href="`#${s}`" class="rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-white/80 transition hover:border-white/30 hover:text-white">{{ $t(`devdocs.nav.${s}`) }}</a>
      </nav>
    </PublicHero>

    <div class="mx-auto max-w-[1000px] space-y-12 px-4 py-12 sm:px-6">
      <section id="start" class="scroll-mt-40 space-y-3">
        <h2 class="text-2xl font-semibold">{{ $t('devdocs.nav.start') }}</h2>
        <ol class="list-inside list-decimal space-y-1 text-slate-700">
          <li>{{ $t('devdocs.start1') }}</li>
          <li>{{ $t('devdocs.start2') }}</li>
          <li>{{ $t('devdocs.start3') }}</li>
        </ol>
        <p class="text-sm text-slate-600">{{ $t('devdocs.plan') }}</p>
        <p class="text-sm text-slate-600">{{ $t('devdocs.baseUrl') }} <code class="rounded bg-white px-2 py-0.5 font-mono" dir="ltr">{{ base }}</code></p>
      </section>

      <section id="auth" class="scroll-mt-40 space-y-3">
        <h2 class="text-2xl font-semibold">{{ $t('devdocs.nav.auth') }}</h2>
        <p class="text-slate-700">{{ $t('devdocs.auth') }}</p>
        <pre class="overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm text-slate-100" dir="ltr"><code>{{ curl }}</code></pre>
        <h3 class="font-semibold">{{ $t('devdocs.scopesTitle') }}</h3>
        <ul class="space-y-1 text-sm">
          <li v-for="s in scopes" :key="s"><code class="font-mono" dir="ltr">{{ s }}</code> · {{ $t(`dev.scope.${s.replace(':', '_')}`) }}</li>
        </ul>
      </section>

      <section id="limits" class="scroll-mt-40 space-y-3">
        <h2 class="text-2xl font-semibold">{{ $t('devdocs.nav.limits') }}</h2>
        <p class="text-slate-700">{{ $t('devdocs.limits') }}</p>
        <pre class="overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm text-slate-100" dir="ltr"><code>{{ envelope }}</code></pre>
        <ul class="space-y-1 text-sm text-slate-700">
          <li v-for="c in ['401', '402', '403', '404', '422', '429']" :key="c"><code class="font-mono">{{ c }}</code> · {{ $t(`devdocs.status.s${c}`) }}</li>
        </ul>
      </section>

      <section id="endpoints" class="scroll-mt-40 space-y-3">
        <h2 class="text-2xl font-semibold">{{ $t('devdocs.nav.endpoints') }}</h2>
        <div class="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table class="w-full text-sm">
            <thead class="border-b border-slate-200 text-slate-500">
              <tr><th class="px-4 py-2 text-start font-medium">{{ $t('devdocs.col.endpoint') }}</th><th class="px-4 py-2 text-start font-medium">{{ $t('devdocs.col.scope') }}</th><th class="px-4 py-2 text-start font-medium">{{ $t('devdocs.col.what') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="e in endpoints" :key="e.m + e.p" class="border-b border-slate-100 last:border-0">
                <td class="whitespace-nowrap px-4 py-2 font-mono" dir="ltr"><span class="me-2 font-semibold">{{ e.m }}</span>{{ e.p }}</td>
                <td class="px-4 py-2 font-mono text-xs" dir="ltr">{{ e.s }}</td>
                <td class="px-4 py-2 text-slate-700">{{ $t(`devdocs.ep.${e.k}`) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="text-sm text-slate-600">{{ $t('devdocs.stockNote') }}</p>
        <p class="text-sm text-slate-600">{{ $t('devdocs.erp') }}</p>
        <pre class="overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm text-slate-100" dir="ltr"><code>{{ stockExample }}</code></pre>
      </section>

      <section id="webhooks" class="scroll-mt-40 space-y-3">
        <h2 class="text-2xl font-semibold">{{ $t('devdocs.nav.webhooks') }}</h2>
        <p class="text-slate-700">{{ $t('devdocs.webhooks') }}</p>
        <ul class="space-y-1 text-sm">
          <li v-for="ev in events" :key="ev"><code class="font-mono" dir="ltr">{{ ev }}</code> · {{ $t(`dev.event.${ev.replace('.', '_')}`) }}</li>
        </ul>
        <pre class="overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm text-slate-100" dir="ltr"><code>{{ payload }}</code></pre>
        <p class="text-sm text-slate-700">{{ $t('devdocs.retries') }}</p>
      </section>

      <section id="verify" class="scroll-mt-40 space-y-3">
        <h2 class="text-2xl font-semibold">{{ $t('devdocs.nav.verify') }}</h2>
        <p class="text-slate-700">{{ $t('devdocs.verify') }}</p>
        <p class="text-sm font-medium">Node.js</p>
        <pre class="overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm text-slate-100" dir="ltr"><code>{{ node }}</code></pre>
        <p class="text-sm font-medium">PHP</p>
        <pre class="overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm text-slate-100" dir="ltr"><code>{{ php }}</code></pre>
      </section>
    </div>
  </div>
</template>
