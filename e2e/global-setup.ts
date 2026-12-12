import { execSync } from 'node:child_process'

/** Fresh e2e database for every run: migrations, reference data, then the E2E accounts. */
export default function globalSetup() {
  const cwd = process.env.E2E_API_DIR ?? '../SaniyaParts'
  const env = { ...process.env, APP_ENV: 'e2e' }
  execSync('php artisan migrate:fresh --seed --force', { cwd, env, stdio: 'inherit' })
  execSync('php artisan e2e:seed', { cwd, env, stdio: 'inherit' })
}
