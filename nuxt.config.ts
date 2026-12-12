import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: ['@pinia/nuxt', '@nuxtjs/i18n'],

  css: ['overlayscrollbars/overlayscrollbars.css', '~/assets/css/main.css'],

  vite: {
    plugins: [tailwindcss()],
  },

  runtimeConfig: {
    // Server-side only: the API's address inside the private network (NUXT_API_BASE_SERVER),
    // e.g. http://nginx/api/v1 in Docker. Empty = use the public address.
    apiBaseServer: '',
    // NUXT_NOINDEX=true on staging: every page is sent with X-Robots-Tag: noindex.
    noindex: false,
    public: {
      // Override with NUXT_PUBLIC_API_BASE
      apiBase: 'http://localhost:8000/api/v1',
    },
  },

  // Baseline security headers (HSTS is set by Nginx, which terminates TLS).
  routeRules: {
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      },
    },
  },

  app: {
    head: {
      titleTemplate: '%s · SaniyaParts',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Find automotive spare parts from verified suppliers in Sharjah and the UAE.' },
        { name: 'theme-color', content: '#0f172a' },
      ],
    },
  },

  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'en',
    detectBrowserLanguage: { useCookie: true, cookieKey: 'sp_locale', redirectOn: 'root' },
    locales: [
      { code: 'en', language: 'en-AE', name: 'English', dir: 'ltr', file: 'en.json' },
      { code: 'ar', language: 'ar-AE', name: 'العربية', dir: 'rtl', file: 'ar.json' },
    ],
  },
})
