# SaniyaParts Web (Nuxt)

Public marketplace plus the Garage, Supplier and Delivery portals. All data comes from the Laravel API in `../SaniyaParts` (`/api/v1`). The admin panel is not here; it lives in the Laravel app at `/admin` (Inertia + Vue).

## Setup

```bash
cp .env.example .env      # NUXT_PUBLIC_API_BASE=http://localhost:8000/api/v1
npm install
npm run dev               # http://localhost:3000
```

The Laravel `.env` `FRONTEND_URL` must match this app's origin for CORS.

## Structure

| Path | Purpose |
|---|---|
| `app/composables/useApi.ts` | API client: bearer token, `X-Company-Id`, `Accept-Language`, envelope unwrapping, `ApiError` |
| `app/stores/auth.ts` | Session, user, companies, active company, post-login routing |
| `app/middleware/auth.ts` | `definePageMeta({ middleware: 'auth', requires: 'can_sell' })` |
| `app/layouts/default.vue` | Public marketplace layout |
| `app/layouts/portal.vue` | Logged-in portal with company switcher and capability-based nav |
| `i18n/locales/{en,ar}.json` | Translations. Arabic renders RTL. Use logical Tailwind classes (`ms-`, `me-`, `start`, `end`) |

## Conventions

- The active company is a UI preference. The API checks membership on every request, so never rely on the client for access control.
- Use the API's envelope `{ success, message, data, meta, errors }`. Show `error.first('field')` under form fields.
- Put every user-facing string in both locale files.
# sanya-frontend
