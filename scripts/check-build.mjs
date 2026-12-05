// Fails the build if a secret ended up in the files that are published.
// Runs after `vite build`: checks every file in dist/ for service-role keys and other secrets.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const files = []
const walk = (d) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : files.push(join(d, f))))
walk('dist')

// Values that must never be published: from the environment, or from .env.local on a dev machine.
const secretNames = ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_DB_PASSWORD', 'SMTP_PASS', 'GOOGLE_CLIENT_SECRET', 'AI_API_KEY', 'SUPABASE_ACCESS_TOKEN']
const local = {}
try {
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.trim().match(/^([A-Z0-9_]+)=(.*)$/)
    if (m) local[m[1]] = m[2].trim()
  }
} catch {
  // no .env.local (CI, Vercel): the process environment is enough
}
const secrets = secretNames.map((n) => [n, process.env[n] || local[n]]).filter(([, v]) => v && v.length >= 8)

const problems = []
for (const f of files) {
  if (!/\.(js|html|css|json|map|txt|webmanifest)$/.test(f)) continue
  const text = readFileSync(f, 'utf8')
  for (const [name, value] of secrets) if (text.includes(value)) problems.push(`${f}: contains the value of ${name}`)
  if (/sb_secret_[A-Za-z0-9_-]{10,}/.test(text)) problems.push(`${f}: contains a Supabase secret key (sb_secret_…)`)
  for (const jwt of text.match(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g) ?? []) {
    try {
      const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString())
      if (payload.role !== 'anon') problems.push(`${f}: contains a JWT with role "${payload.role}"`)
    } catch {
      problems.push(`${f}: contains an unreadable JWT`)
    }
  }
  if (/fonts\.(googleapis|gstatic)\.com/.test(text)) problems.push(`${f}: refers to Google Fonts`)
}

if (problems.length) {
  console.error('Build check failed:\n' + problems.join('\n'))
  process.exit(1)
}
console.log(`Build check passed: ${files.length} files, no service-role key or other secret, no Google Fonts.`)
