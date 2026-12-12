/** Staging / pilot copies set NUXT_NOINDEX=true so they never appear in search results. */
export default defineEventHandler((event) => {
  if (useRuntimeConfig(event).noindex) setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
})
