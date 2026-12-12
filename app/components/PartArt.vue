<script setup lang="ts">
/**
 * Flat illustrations of common parts, used where a listing has no photo and on promotional
 * banners. `kind` is a part type, or a category slug that is mapped to the nearest drawing.
 */
const props = defineProps<{ kind?: string | null }>()

type Kind = 'disc' | 'wheel' | 'battery' | 'filter' | 'piston' | 'headlight' | 'radiator' | 'gears' | 'car' | 'plug' | 'box'

const rules: [RegExp, Kind][] = [
  [/brake|caliper/, 'disc'],
  [/filter/, 'filter'],
  [/batter/, 'battery'],
  [/light|lamp/, 'headlight'],
  [/radiator|cooling|water-pump|ac-|compressor/, 'radiator'],
  [/gear|clutch|transmission|drive|transfer/, 'gears'],
  [/engine|cylinder|gasket|timing|mount|piston/, 'piston'],
  [/shock|control-arm|ball|steering|suspension|wheel|tyre|tire/, 'wheel'],
  [/body|bumper|door|bonnet|fender|grille|mirror|car/, 'car'],
  [/electr|alternator|starter|sensor|ecu|plug|spark/, 'plug'],
]
const art = computed<Kind>(() => {
  const k = (props.kind ?? '').toLowerCase()
  if (['disc', 'wheel', 'battery', 'filter', 'piston', 'headlight', 'radiator', 'gears', 'car', 'plug', 'box'].includes(k)) return k as Kind
  return rules.find(([re]) => re.test(k))?.[1] ?? 'box'
})
const uid = useId()
</script>

<template>
  <svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient :id="`${uid}-o`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ff8a3d" /><stop offset="1" stop-color="#ea580c" />
      </linearGradient>
      <linearGradient :id="`${uid}-s`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#e2e8f0" /><stop offset="1" stop-color="#94a3b8" />
      </linearGradient>
      <linearGradient :id="`${uid}-n`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1e2b45" /><stop offset="1" stop-color="#0b1628" />
      </linearGradient>
    </defs>
    <ellipse cx="100" cy="136" rx="62" ry="6" fill="#0b1628" opacity=".08" />

    <!-- Brake disc with caliper -->
    <g v-if="art === 'disc'">
      <circle cx="92" cy="72" r="56" :fill="`url(#${uid}-s)`" />
      <circle cx="92" cy="72" r="56" stroke="#64748b" stroke-width="1.5" opacity=".5" />
      <circle cx="92" cy="72" r="44" stroke="#64748b" stroke-width="1" opacity=".35" stroke-dasharray="2 5" />
      <g fill="#64748b" opacity=".55">
        <circle cx="92" cy="30" r="2.6" /><circle cx="122" cy="42" r="2.6" /><circle cx="134" cy="72" r="2.6" /><circle cx="122" cy="102" r="2.6" />
        <circle cx="92" cy="114" r="2.6" /><circle cx="62" cy="102" r="2.6" /><circle cx="50" cy="72" r="2.6" /><circle cx="62" cy="42" r="2.6" />
      </g>
      <circle cx="92" cy="72" r="24" :fill="`url(#${uid}-n)`" />
      <circle cx="92" cy="72" r="9" fill="#e2e8f0" />
      <g fill="#94a3b8"><circle cx="92" cy="57" r="3" /><circle cx="106" cy="67" r="3" /><circle cx="101" cy="84" r="3" /><circle cx="83" cy="84" r="3" /><circle cx="78" cy="67" r="3" /></g>
      <path d="M128 26c16 8 26 24 26 46s-10 38-26 46l-8-14c10-6 16-18 16-32s-6-26-16-32z" :fill="`url(#${uid}-o)`" />
      <rect x="141" y="58" width="10" height="28" rx="3" fill="#fff" opacity=".35" />
    </g>

    <!-- Wheel / tyre -->
    <g v-else-if="art === 'wheel'">
      <circle cx="100" cy="72" r="58" :fill="`url(#${uid}-n)`" />
      <circle cx="100" cy="72" r="58" stroke="#334155" stroke-width="6" stroke-dasharray="4 6" opacity=".6" />
      <circle cx="100" cy="72" r="38" :fill="`url(#${uid}-s)`" />
      <g stroke="#64748b" stroke-width="7" stroke-linecap="round">
        <path d="M100 44v18" /><path d="M126.6 63.3l-17.1 5.6" /><path d="M116.5 94.6l-10.6-14.6" /><path d="M83.5 94.6l10.6-14.6" /><path d="M73.4 63.3l17.1 5.6" />
      </g>
      <circle cx="100" cy="72" r="11" :fill="`url(#${uid}-o)`" />
      <circle cx="100" cy="72" r="4" fill="#fff" opacity=".7" />
    </g>

    <!-- Battery -->
    <g v-else-if="art === 'battery'">
      <rect x="44" y="40" width="112" height="84" rx="10" :fill="`url(#${uid}-n)`" />
      <rect x="44" y="40" width="112" height="20" rx="10" :fill="`url(#${uid}-o)`" />
      <rect x="44" y="52" width="112" height="8" :fill="`url(#${uid}-o)`" />
      <rect x="60" y="28" width="18" height="14" rx="3" fill="#94a3b8" />
      <rect x="122" y="28" width="18" height="14" rx="3" fill="#94a3b8" />
      <path d="M65 80h8M69 76v8" stroke="#fff" stroke-width="3" stroke-linecap="round" />
      <path d="M127 80h8" stroke="#fff" stroke-width="3" stroke-linecap="round" />
      <path d="M103 70l-12 20h10l-4 18 14-24h-10l4-14z" fill="#fb923c" />
    </g>

    <!-- Oil filter -->
    <g v-else-if="art === 'filter'">
      <rect x="62" y="34" width="76" height="92" rx="12" :fill="`url(#${uid}-o)`" />
      <rect x="62" y="34" width="76" height="16" rx="8" fill="#0b1628" />
      <rect x="70" y="58" width="60" height="40" rx="6" fill="#fff" opacity=".92" />
      <path d="M78 70h44M78 78h32M78 86h38" stroke="#94a3b8" stroke-width="3" stroke-linecap="round" />
      <g stroke="#c2410c" stroke-width="3" opacity=".7"><path d="M68 108h64" /><path d="M68 114h64" /><path d="M68 120h64" /></g>
      <ellipse cx="100" cy="30" rx="22" ry="6" fill="#94a3b8" />
    </g>

    <!-- Piston (engine) -->
    <g v-else-if="art === 'piston'">
      <rect x="64" y="22" width="72" height="56" rx="10" :fill="`url(#${uid}-s)`" />
      <g stroke="#64748b" stroke-width="3"><path d="M64 36h72" /><path d="M64 44h72" /><path d="M64 52h72" /></g>
      <circle cx="100" cy="64" r="8" :fill="`url(#${uid}-n)`" />
      <path d="M92 66l-8 46h32l-8-46z" :fill="`url(#${uid}-n)`" />
      <circle cx="100" cy="116" r="16" :fill="`url(#${uid}-o)`" />
      <circle cx="100" cy="116" r="6" fill="#fff" opacity=".8" />
    </g>

    <!-- Headlight -->
    <g v-else-if="art === 'headlight'">
      <path d="M30 70c0-26 22-44 54-44h46c22 0 40 16 40 40v8c0 22-18 38-40 38H76c-26 0-46-18-46-42z" :fill="`url(#${uid}-n)`" />
      <circle cx="86" cy="72" r="26" fill="#e2e8f0" />
      <circle cx="86" cy="72" r="16" fill="#fff" />
      <circle cx="86" cy="72" r="7" fill="#fde68a" />
      <rect x="120" y="56" width="34" height="10" rx="5" :fill="`url(#${uid}-o)`" />
      <rect x="120" y="76" width="26" height="8" rx="4" fill="#94a3b8" />
      <g stroke="#fb923c" stroke-width="3" stroke-linecap="round" opacity=".8"><path d="M14 60l-10-4" /><path d="M14 72H2" /><path d="M14 84l-10 4" /></g>
    </g>

    <!-- Radiator -->
    <g v-else-if="art === 'radiator'">
      <rect x="36" y="30" width="128" height="92" rx="8" :fill="`url(#${uid}-n)`" />
      <rect x="46" y="40" width="108" height="72" rx="4" fill="#cbd5e1" />
      <g stroke="#94a3b8" stroke-width="3"><path d="M56 40v72" /><path d="M68 40v72" /><path d="M80 40v72" /><path d="M92 40v72" /><path d="M104 40v72" /><path d="M116 40v72" /><path d="M128 40v72" /><path d="M140 40v72" /></g>
      <rect x="150" y="18" width="16" height="20" rx="4" :fill="`url(#${uid}-o)`" />
      <rect x="26" y="96" width="14" height="10" rx="3" :fill="`url(#${uid}-o)`" />
    </g>

    <!-- Gears (transmission) -->
    <g v-else-if="art === 'gears'">
      <g :fill="`url(#${uid}-n)`">
        <circle cx="78" cy="78" r="38" />
        <rect v-for="a in [0, 45, 90, 135, 180, 225, 270, 315]" :key="`a${a}`" x="71" y="30" width="14" height="16" rx="3" :transform="`rotate(${a} 78 78)`" />
      </g>
      <circle cx="78" cy="78" r="14" fill="#e2e8f0" />
      <g :fill="`url(#${uid}-o)`">
        <circle cx="136" cy="54" r="24" />
        <rect v-for="a in [0, 60, 120, 180, 240, 300]" :key="`b${a}`" x="130" y="22" width="12" height="12" rx="3" :transform="`rotate(${a} 136 54)`" />
      </g>
      <circle cx="136" cy="54" r="8" fill="#fff" opacity=".85" />
    </g>

    <!-- Car (body parts) -->
    <g v-else-if="art === 'car'">
      <path d="M22 96c0-10 6-16 16-18l18-4 20-20c6-6 12-8 20-8h28c10 0 18 4 24 12l14 16 20 4c8 2 14 8 14 16v10c0 4-3 6-6 6H28c-4 0-6-2-6-6z" :fill="`url(#${uid}-o)`" />
      <path d="M80 58c4-4 8-6 14-6h12v22H64zM114 52h12c6 0 10 2 14 6l12 16h-38z" fill="#fff" opacity=".85" />
      <circle cx="62" cy="114" r="16" :fill="`url(#${uid}-n)`" /><circle cx="62" cy="114" r="6" fill="#cbd5e1" />
      <circle cx="146" cy="114" r="16" :fill="`url(#${uid}-n)`" /><circle cx="146" cy="114" r="6" fill="#cbd5e1" />
      <rect x="168" y="88" width="10" height="6" rx="3" fill="#fde68a" />
    </g>

    <!-- Spark plug (electrical) -->
    <g v-else-if="art === 'plug'">
      <rect x="88" y="14" width="24" height="14" rx="4" fill="#94a3b8" />
      <path d="M86 28h28l-4 40H90z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2" />
      <g stroke="#cbd5e1" stroke-width="2"><path d="M88 38h24" /><path d="M89 48h22" /><path d="M90 58h20" /></g>
      <path d="M80 68h40v18H80z" :fill="`url(#${uid}-n)`" />
      <path d="M88 86h24v26H88z" :fill="`url(#${uid}-s)`" />
      <g stroke="#64748b" stroke-width="2"><path d="M88 92h24" /><path d="M88 98h24" /><path d="M88 104h24" /></g>
      <path d="M100 112v10M100 128h10v-6" stroke="#64748b" stroke-width="3" stroke-linecap="round" />
      <path d="M140 60l-10 16h8l-4 14 12-18h-8l4-12z" fill="#fb923c" />
    </g>

    <!-- Box (default) -->
    <g v-else>
      <path d="M100 22l58 26v60l-58 26-58-26V48z" :fill="`url(#${uid}-o)`" />
      <path d="M100 74l58-26v60l-58 26z" fill="#c2410c" opacity=".55" />
      <path d="M42 48l58 26 58-26" stroke="#fff" stroke-width="2" opacity=".5" />
      <path d="M70 35l58 26v18" stroke="#fff" stroke-width="6" opacity=".55" />
    </g>
  </svg>
</template>
