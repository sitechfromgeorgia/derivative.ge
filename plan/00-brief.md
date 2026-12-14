# derivative.ge — product brief (from Edo, 2026-12-14)

## Core product
B2B FX hedging platform for **legal entities** that buy foreign currency (importers, distributors).
The public site is informational; the real value is the signed-in operations system behind it.

## Core flow (must drive the data model and UX)
1. Company registers → creates a legal-entity profile.
2. Uploads invoices (PDF / Excel / scans).
3. System extracts invoice data: supplier, invoice number, issue date, due date, currency, amount, line items.
4. System builds a **payment timeline** and **currency exposure**: what is payable when, how much of which currency, total GEL equivalent.
5. Company can **fix/lock a rate for a specific date** so it knows the exact GEL cost and can buy the currency at the same amount when the goods arrive.
6. Company submits a **hedge request** (currency, amount, value date / tenor).
7. derivative.ge aggregates requests, goes to **banks**, negotiates the best terms, executes the hedge (forward / option / swap) and **allocates the hedged amount** back to each company.
8. Company sees the hedged amount/rate and uses it to pay the supplier on the agreed date.

## Non-negotiable engineering rule
AI is used only for document understanding / field mapping. **Numbers, totals, currencies, dates, conversions and validations are processed by deterministic code** (decimal arithmetic, schema validation, cross-checks, human confirmation). An LLM must never invent or alter a monetary amount. Every change is versioned and audited.

## What we build now
- Organise and perfect the public site: everything already on it is informative and stays.
- Lay the **foundation** for the platform behind it (auth, company profile, invoice upload, timeline, exposure, rate lock, hedge request, admin).
- Next.js + PostgreSQL + VPS (Docker/Dokploy) later; current production is a Cloudflare Worker + D1.

## Design direction
Dark Cinema: near-black ink `#0C0E14`, warm gold `#D4A574`, Fraunces + Outfit + Noto Serif/Sans Georgian, grain, animated numeric/math background. Dashboard-first inside; editorial public site outside.
