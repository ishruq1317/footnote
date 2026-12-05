<div align="center">

<img src="public/logo.svg" alt="Footnote" width="280">

**Carbon accounting for small companies, where every number cites its source.**

[![Live demo](https://img.shields.io/badge/live%20demo-open-1F5C4D)](https://footnote-orpin.vercel.app)
[![CI](https://github.com/ishruq1317/footnote/actions/workflows/ci.yml/badge.svg)](https://github.com/ishruq1317/footnote/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-C98A1B)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-1B1B18?logo=react)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-1B1B18?logo=typescript)
![Supabase](https://img.shields.io/badge/Supabase-EU-1B1B18?logo=supabase)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-dark.png">
  <img src="docs/screenshots/dashboard-light.png" alt="The Footnote dashboard: total footprint by scope, monthly trend, sites and data quality for the demo company.">
</picture>

## Try it

- **Live site:** https://footnote-orpin.vercel.app
- **Demo:** press **Open the demo** on the home page. You get a private copy of a fictional company (Brightwater Print & Pack GmbH, labelled as demo everywhere) without creating an account. Each copy is deleted after 24 hours.
- **A shared report:** in the demo, open **Reports**, choose a language and press **Create share link**. The link opens a frozen, read-only copy that anyone can view until it expires or you revoke it.

## Features

Every figure opens its working: hover, tap or focus a number to see *quantity × factor = result*, the factor's source, year and licence.

<img src="docs/screenshots/cited.gif" alt="Hovering the total footprint opens its working: the activity quantities, the factors used and their sources." width="640">

**Getting data in**
- **Onboarding** on one page: company, country, size, revenue, reporting and base year, and sites.
- **Activity entry** for fuels, fleet, electricity, heat, business travel, commuting and hotel nights, with the evidence file attached (stored privately in the EU).
- **CSV import** with column mapping (headers recognised in six languages), per-line errors and duplicate detection.

**The numbers**
- **Factor library:** versioned, immutable factors, each with its source, year, licence and link. A new factor version never changes old results until you choose to recalculate.
- **Recalculation** with a preview of what changes, and an audit trail entry for every change.
- **Dashboard:** total by scope, location- and market-based Scope 2, monthly trend, sites, categories, intensity per employee and per revenue, data quality and completeness.

**Acting on it**
- **Targets and plan:** a reduction target with a path from the base year, projected against actuals, and a list of actions with expected savings.
- **Report builder:** pick the year, the sections and the report language (independent of the interface language). Every figure in the report has a numbered footnote. Print to PDF from the browser.
- **Share links:** a snapshot of the report frozen at the moment of sharing, read through a database function that returns only that snapshot. Links expire after 7, 30 or 90 days and can be revoked.

**Running it**
- **Team:** owner, editor and viewer roles, invites by link.
- **Account:** JSON export of all your data; deleting your account removes your companies (where you are the only owner) and their evidence files.
- **Six languages** (English, German, French, Spanish, Italian, Dutch), with the language in the URL.

| | | |
|---|---|---|
| ![Activity entry](public/screenshots/feature-entry.png) | ![CSV import](public/screenshots/feature-import.png) | ![Targets](public/screenshots/feature-targets.png) |
| Activity entry | CSV import with line-numbered errors | Target path and actions |

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| UI | React 19, TypeScript (strict), Vite 8, React Router | A static single-page app: cheap to host, fast to load. |
| Styling | Tailwind CSS 4, shadcn/ui (Radix), Lucide icons | Accessible primitives, owned in the repo rather than a black-box library. |
| Type | Instrument Sans and Instrument Serif, self-hosted with Fontsource | No runtime request to Google Fonts. |
| Charts | Recharts and hand-drawn SVG | Each chart ships with a data table for screen readers. |
| Backend | Supabase (EU region): Postgres with row-level security, Auth, Storage, pg_cron | Every table is protected in the database, not in the browser. |
| Engine | Pure TypeScript (`src/engine`) | The same calculation runs in the app, the demo seed and the tests. |
| Languages | i18next, locale in the URL | Six complete locales, checked by a test. |
| Consent | vanilla-cookieconsent | Nothing optional is stored or loaded before a choice. |
| Import | Papaparse | Streaming CSV parsing in the browser. |
| Tests | Vitest, Playwright with axe-core, pgTAP | Engine, report, locales, end-to-end flows, accessibility and RLS. |
| CI and hosting | GitHub Actions, Vercel | Checks on every push; Vercel serves the static build with security headers. |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React SPA] --> Engine[Calculation engine<br/>pure TypeScript]
    UI --> Client[supabase-js<br/>anon key]
  end
  Client -->|HTTPS, JWT| API[Supabase API]
  API --> DB[(Postgres<br/>row-level security)]
  API --> Auth[Auth]
  API --> Storage[(Storage<br/>evidence bucket, private)]
  Cron[pg_cron] -->|purge demo sandboxes| DB
  Reader[Report reader<br/>no account] -->|get_shared_report token| API
  Vercel[Vercel<br/>static files + headers] --> UI
```

```mermaid
erDiagram
  organisations ||--o{ memberships : has
  organisations ||--o{ sites : has
  organisations ||--o{ activity_records : records
  sites ||--o{ activity_records : at
  activity_records ||--o{ results : produces
  emission_factors ||--o{ results : "cited by"
  organisations |o--o{ emission_factors : "adds its own"
  organisations ||--o| targets : sets
  organisations ||--o{ actions : plans
  organisations ||--o{ reports : builds
  reports ||--o{ share_links : "shared as"
  organisations ||--o{ invites : sends
  organisations ||--o{ audit_log : "logs to"
```

Results are stored with the factor key, version and value they used, so a figure can always be traced back even after a newer factor is imported. Shared factors have no organisation; a company's own factors belong to it. `unit_conversions` is a standalone lookup table.

## Method and data sources

Footnote follows the scope structure of the GHG Protocol (Scopes 1, 2 and selected Scope 3 categories, Scope 2 reported location-based and market-based). It does **not** claim certification, compliance, assurance or verification, and its reports are not audited.

Every factor in the library was imported from a published file with its source, year, licence and link; none was typed from memory. `data/factors.json` is the imported library:

| Source | What it covers | Licence |
|---|---|---|
| [UK Government GHG Conversion Factors for Company Reporting 2025 and 2026](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026) (DESNZ) | Fuels, fleet, district heating, air and rail travel, car travel, commuting, hotel nights | [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) |
| [Ember, Yearly Electricity Data](https://ember-energy.org/data/yearly-electricity-data/) | Grid electricity, 2023 to 2025, for 30 European countries | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

Known limits of the method:
- Electricity uses Ember's lifecycle emissions intensity of generation for each country. It is not a residual mix. Without a supplier-specific factor, market-based Scope 2 falls back to the location-based figure, and the report says so.
- The UK factors are used for fuels and travel in every country, and as the fallback where no national factor exists. That fallback is flagged on the result and in its footnote. They are a proxy, not a national factor for each country.
- Companies can add their own factors (for example a supplier's electricity factor). These must name a source and are marked as company factors in every trail.

## Privacy and accessibility

- Data is stored in a Supabase project in an EU region. Row-level security isolates every company; viewers cannot write; the audit log is append-only; factors are immutable once imported.
- Only necessary storage is used before consent. Optional analytics (Plausible, cookieless) loads only after you accept it and only if it is configured. The consent banner offers Accept all, Reject all and Customise with equal weight, in all six languages.
- Security headers come from Vercel (`vercel.json`): `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, a strict referrer policy and a permissions policy. The rest of the Content Security Policy is a `<meta>` tag added at build time; `frame-ancestors` cannot be set through a meta tag, which is why it is a header.
- The site build is scanned for the service-role key and other secrets after every build (`scripts/check-build.mjs`).
- Accessibility: keyboard access throughout, visible focus, 44 px touch targets, a data table behind every chart, reduced motion respected, and axe checks in the end-to-end tests (WCAG 2.2 AA rules). Figures use tabular numerals: Instrument Sans has them; Instrument Serif does not, so it is not used for figures.
- The legal pages (privacy policy, terms, imprint, cookie policy) are **templates** with `[PLACEHOLDERS]`. They need review by a lawyer before real use.

## Run it locally

Prerequisites: Node 24 (as in CI), and Docker if you want a local Supabase.

```bash
npm ci
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:5173
```

| Variable | Where | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | browser build | Your Supabase project URL. |
| `VITE_SUPABASE_ANON_KEY` | browser build | The anon (publishable) key. Public by design: RLS protects the data. |
| `VITE_SITE_URL` | browser build, optional | Absolute site URL for share images. On Vercel the production URL is used automatically. |
| `VITE_EMAIL_ENABLED` | browser build, optional | `true` only when SMTP is set up in Supabase. Turns on magic links and password-reset emails. |
| `VITE_GOOGLE_ENABLED` | browser build, optional | `true` only when the Google provider is set up in Supabase. |
| `VITE_ANALYTICS_DOMAIN` | browser build, optional | Plausible domain. Loads only after consent. |
| `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD` | your machine only | For `supabase link` and `supabase db push`. |
| `SMTP_*`, `GOOGLE_*`, `AI_API_KEY` | Supabase dashboard only | Never in the site build. |

**Password-reset and magic-link emails need SMTP.** Supabase's built-in mailer is limited to a few messages an hour and meant for testing. Until you add an SMTP provider in Supabase (Authentication → Emails) and set `VITE_EMAIL_ENABLED=true`, the app offers password sign-in and hides email-only flows.

Database:

```bash
npx supabase start            # local stack in Docker, applies supabase/migrations
npx supabase link --project-ref <ref> && npx supabase db push   # a hosted project
```

Re-importing factors: `npm run import-factors` downloads the published files (cached in `.cache/factors`) and writes `data/factors.json` and a migration that calls `import_factor` for each row; existing factors are never changed, a changed value becomes a new version. Run `npm run seed-demo` afterwards to regenerate the demo company with the new library.

| Command | What it does |
|---|---|
| `npm run dev` | Development server. |
| `npm run build` | Typecheck, production build, then a scan of `dist` for secrets. |
| `npm run preview` | Serve the build on port 4173. |
| `npm run typecheck`, `npm run lint` | TypeScript and oxlint. |
| `npm run screenshots` | Regenerate `public/screenshots` and `docs/screenshots` from the running demo. |
| `npm run brand` | Regenerate the logo, icons and share images. |

## Tests

| Command | Covers |
|---|---|
| `npm test` | Vitest: the engine (each factor applied as quantity × factor, unit conversion, location- and market-based Scope 2), CSV parsing, the report (every figure resolves to a sourced footnote; snapshots do not change when factors or inputs do), insights, number formatting, and that all six locales have the same keys and placeholders. |
| `npx supabase test db` | pgTAP: cross-company isolation, viewer read-only, append-only audit log, immutable factors, revoked factor import for clients, demo-only sandbox creation, and share links (valid, expired, revoked). |
| `npm run e2e` | Playwright with axe: consent (nothing stored before a choice, equal buttons, reject-all, banner language switch, reopening settings), the six languages, legal pages, accessibility of the public pages and, with a backend, sign-up, onboarding, adding a bill and checking its total, CSV import, a shared report in German and its revocation, sign-out and the demo. |

CI (`.github/workflows/ci.yml`) runs all of them on every push, against a local Supabase started inside the job.

## Roadmap and known limits

Later, once the MVP has users: reading a utility bill (PDF or photo) into a draft record behind an optional AI key; spend-based Scope 3 for purchased goods; supplier questionnaires; an export shaped for the EU's voluntary SME standard (VSME); multi-year restatement; imports from accounting software.

Known limits today:
- No assured or verified reports, no offsets, no product-level life-cycle analysis. These are out of scope on purpose.
- The interface translations were written with machine help and need review by native speakers (`docs/TRANSLATION-REVIEW.md`).
- The legal pages are templates awaiting legal review.
- Email flows need SMTP (see above).
- Reports are printed to PDF by the browser; there is no server-side PDF.

## Licence and credits

MIT, see [LICENSE](LICENSE).

Third-party notices:
- Emission factors: UK Government GHG Conversion Factors (DESNZ), Crown copyright, [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Electricity: [Ember](https://ember-energy.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Fonts: Instrument Sans and Instrument Serif, SIL Open Font License 1.1, via Fontsource.
- Icons: Lucide (ISC). Components: shadcn/ui (MIT) on Radix UI (MIT).
- Libraries: React, React Router, Recharts, i18next, Papaparse, vanilla-cookieconsent, supabase-js, Zod, sonner (all MIT).
