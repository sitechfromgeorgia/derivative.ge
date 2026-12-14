# derivative.ge platform

B2B FX hedging operations platform for Georgian legal entities.

```
apps/web        Next.js 15 (public site, client app, desk, bank portal, admin, API)
apps/worker     pg-boss jobs (NBG rates, email, quote expiry, reminders, audit)
apps/ocr        PDF rasterization + Tesseract (isolated CPU worker)
packages/db     Drizzle schema, migrations, tenant repositories
packages/core   money, exposure, allocation, pricing, validation
packages/documents  PDF/Excel/OCR parsers, extraction templates
```

## Principles

- Money is `numeric(20,6)` in PostgreSQL and `decimal.js` in code. No floats.
- AI only proposes fields (`span_id`); code reads and validates the numbers.
- Every financial row carries `company_id`; PostgreSQL RLS + repository guard.
- Four-eye approval on invoices, rate locks, hedge execution and allocations.
- Append-only audit log with hash chain.

## Local

```bash
pnpm install
cp .env.example .env
pnpm db:generate
pnpm db:migrate
pnpm dev
```

Planning documents live in `../plan/` and `../MASTER-PLAN.md`.
