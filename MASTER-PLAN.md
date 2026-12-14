# derivative.ge — ერთიანი სამაგისტრო გეგმა (v1.0)

**თარიღი:** 2026-12-14 · **სტატუსი:** დასამტკიცებელი · **მომზადდა:** 4 საბ-აგენტის (დიზაინი, არქიტექტურა, პროდუქტი/QA, FX ბირთვი) სინთეზი

---

## 1. პროდუქტის თეზისი

derivative.ge არის **B2B FX ჰეჯირების ოპერაციული სისტემა იურიდიული პირებისთვის**, რომლებიც ვალუტას ყიდულობენ. საჯარო საიტი (სერვისები, სიახლეები, ტრენინგები, გლოსარიუმი, კალკულატორები) რჩება ნდობისა და ლიდ-გენერაციის არხად; ნამდვილი ღირებულება კაბინეტის მიღმაა.

**ბირთვის ნაკადი:**

```
ინვოისის ატვირთვა → მონაცემების ამოღება → ადამიანის დადასტურება
→ გადახდების timeline → ვალუტის ექსპოზიცია (როდის / რა ვალუტა / რამდენი)
→ კურსის დაფიქსირება (rate lock) → ჰეჯის მოთხოვნა
→ მოთხოვნების აგრეგაცია → ბანკების RFQ → კოტირებების შედარება
→ 4-eye დამტკიცება → ჰეჯის შესრულება → allocation → settlement
```

**პლატფორმის როლი:** workflow და record system — ტრანზაქციას ასრულებს ლიცენზირებული ბანკი, ჩვენ ვაორკესტრირებთ, ვადარებთ და ვაფიქსირებთ. ეს არის აგენტური (broker) მოდელი და არა principal — იურიდიული დადასტურება სავალდებულოა Phase 2-მდე.

**ურყევი წესი:** AI მხოლოდ დოკუმენტის ამოცნობას/ველების mapping-ს ეხმარება. რიცხვებს, ჯამებს, ვალუტებს, თარიღებს, კონვერტაციასა და allocation-ს **დეტერმინისტული კოდი** ითვლის (`decimal.js`, `numeric`). LLM არასდროს ქმნის ან ცვლის თანხას; ყოველი ცვლილება version-ირებული და აუდიტირებულია.

---

## 2. MVP-ის საზღვრები

| პრიორიტეტი | რა შედის | რა არ შედის |
|---|---|---|
| **P0 — ბირთვი (14 კვირა)** | კომპანიის რეგისტრაცია/KYC, ინვოისის ატვირთვა/ამოღება/დადასტურება, timeline, ექსპოზიცია, rate lock, ჰეჯის მოთხოვნა, ბანკის პორტალი/კოტირება, 4-eye, execution, allocation, settlement tracking, notifications, audit, 5 როლი | ბანკის API, ონლაინ გადახდები, e-signature, custody, საკუთარი trading venue, ავტომატური ჰეჯინგი, mobile app |
| **P1 — ინტეგრაციები (Q2 2027)** | ბანკის API/webhook, e-sign, 1C/Xero ექსპორტი, multi-entity, SSO, PWA, quote templates | — |
| **P2 — გაფართოება (2027+)** | გადახდები, custody, marketplace, AI pricing, მობილური აპი, ბუღალტრული ავტომატიზაცია | — |

**Launch criteria:** 3 ბანკი ხელშეკრულებული; 10 pilot კომპანია; KYC 100% პირველ ჰეჯამდე; extraction accuracy ≥95% (amount/currency/due date); პირველი სრული ჰეჯი end-to-end; 0 critical security finding.

---

## 3. არქიტექტურა

### 3.1 Stack

| ფენა | არჩევანი | რატომ |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | SSR/ISR საჯაროზე, SSR აპზე, ერთი codebase |
| Repo | **pnpm monorepo**: `apps/web`, `apps/worker`, `apps/ocr`, `packages/{db,core,documents,config}` | OCR CPU-მძიმეა — ცალკე კონტეინერი |
| DB | **PostgreSQL 17 + Drizzle ORM** | ტრანზაქციული მთლიანობა, RLS, exact decimal |
| Auth | **better-auth** (email/password + Google, verification, reset, 2FA) | Postgres-native session, ნაკლები hand-rolled კოდი |
| Jobs | **pg-boss** | Redis არ სჭირდება; transactional enqueue, retry, cron |
| Files | **Cloudflare R2** (Object Lock) ან S3 | იაფი egress, WORM, signed URL |
| OCR | **Tesseract 5** (kat+eng+rus) + `pdfjs-dist` + `exceljs`; cloud fallback ცხრილებზე | data residency, ღირებულება |
| Deploy | **Docker + Dokploy** on VPS (8 vCPU/16 GB/160 GB NVMe), Cloudflare წინ | rolling deploy, backups, control |
| Observability | pino + Sentry + Better Stack; `/api/health` და `/api/health/deep` | ინციდენტების ადრეული დაჭერა |

### 3.2 მონორეპოს სტრუქტურა

```
derivative.ge/
├── apps/web/        Next.js: (site), (auth), (app), (desk), (bank), admin, api
├── apps/worker/     pg-boss: rates, email, quote expiry, reminders, audit verify
├── apps/ocr/        PDF raster + Tesseract, concurrency 2, 3 GB limit
├── packages/db/     Drizzle schema, migrations, tenant repositories
├── packages/core/   money, exposure, allocation, pricing, validation
├── packages/documents/ pdf, excel, ocr, templates, reconcile
├── packages/config/ tsconfig/eslint/prettier
├── docker-compose.yml
└── .github/workflows/ci.yml
```

### 3.3 Route map (კანონიკური)

| Route | დანიშნულება | წვდომა |
|---|---|---|
| `/[lang]`, `/services/[slug]`, `/news/[slug]`, `/training/[slug]`, `/glossary/[slug]`, `/tools/*` | საჯარო საიტი | public |
| `/[lang]/{login,register,verify-email,forgot-password}` | auth | guest |
| `/app` | კომპანიის dashboard | member |
| `/app/invoices`, `/app/invoices/upload`, `/app/invoices/[id]` | ინვოისები/review | company_user+ |
| `/app/exposure`, `/app/documents` | timeline/ექსპოზიცია | member |
| `/app/rate-locks`, `/app/hedges`, `/app/hedges/[id]`, `/app/quotes/[requestId]` | lock/მოთხოვნა/კოტირება | company_user+ |
| `/app/company/{profile,users,kyc}`, `/app/settings` | კომპანია/გუნდი/KYC | company_admin |
| `/desk`, `/desk/inbox`, `/desk/companies/[id]`, `/desk/requests/[id]`, `/desk/kyc` | პლატფორმის დესკი | analyst/compliance |
| `/bank`, `/bank/requests`, `/bank/requests/[id]`, `/bank/quotes`, `/bank/profile` | ბანკის პორტალი | bank_partner |
| `/admin`, `/admin/{news,services,trainings,glossary,media,companies,banks,users,kyc,audit,config}` | CMS/ადმინი | super_admin/content_editor |
| `/api/auth/[...all]`, `/api/v1/*`, `/api/mcp`, `/api/health` | API | mixed |

**URL პოლიტიკა:** ქართული root-ზე (`/`), ინგლისური `/en/...`; აპი ერთ URL სივრცეში, ენა პროფილში, `noindex`. მრავალკომპანიიანი user ირჩევს კომპანიას topbar-იდან; URL-ში კომპანიის ID არ ჩანს.

### 3.4 მონაცემთა მოდელი (ბირთვი)

**კონვენციები:** UUID PK; დრო `timestamptz` UTC; კალენდარი `date`; **ფული `numeric(20,6)`**, კურსი `numeric(20,10)`, confidence `numeric(4,3)`; არც ერთი `real`/`double precision` ფინანსურ სვეტში; `company_id` ყველა ბიზნეს ცხრილში; ფინანსური ჩანაწერი არასდროს იშლება.

| ცხრილი | დანიშნულება | საკვანძო ველები |
|---|---|---|
| `companies` | იურიდიული პირი | legal_name, tax_id, country, base_currency, status, kyc_status, credit_limit_gel |
| `company_members` | კომპანიის წევრები | company_id, user_id, role, approval_limit_gel |
| `users` | მომხმარებლები | email, phone, locale, platform_role, mfa_enabled |
| `kyc_cases` | KYC/AML | company_id, status, ubo_data, reviewer_id, approved_by, expires_at |
| `documents` | ფაილები | company_id, kind, storage_key, sha256, mime, size, virus_status, retention_until |
| `document_spans` | ტექსტის ფრაგმენტები | document_id, page, char_start/end, bbox, text, text_hash |
| `extraction_runs` | AI/OCR run | document_id, provider, model, prompt_version, confidence, tokens, cost_usd |
| `extraction_fields` | ველების provenance | run_id, field_name, span_id, parsed_value, confidence, validators, corrected_value |
| `invoices` | ინვოისი | company_id, supplier_id, number, issue/due date, currency, stated_total, computed_total, status, fingerprint, version |
| `invoice_lines` | line items | invoice_id, line_no, description, qty, unit_price, line_total, tax_rate, tax_amount |
| `payment_obligations` | გადახდის ვალდებულება | invoice_id, due_date, value_date, amount, currency, status, hedged_amount, paid_amount |
| `exposures` | ექსპოზიციის bucket | company_id, currency, bucket_start/end, gross, net, gel_indicative, locked_gel, unhedged |
| `rate_locks` | კურსის ფიქსაცია | company_id, currency, notional, used_amount, source, base_rate, points, spread_bps, all_in_rate, expires_at, status |
| `hedge_requests` | ჰეჯის მოთხოვნა | company_id, currency, notional, tenor, value_date, max_rate, status, batch_id |
| `hedge_request_items` | ინვოისებზე მიბმა | request_id, obligation_id, amount, rate_lock_id |
| `quote_batches` | აგრეგაცია | currency, value_date, total_notional, status |
| `bank_quotes` | ბანკის კოტირება | batch_id, bank_id, rate, points, spread_bps, fee, all_in_rate, valid_until, status |
| `hedges` | შესრულებული ჰეჯი | batch_id, bank_id, quote_id, instrument, notional, executed_rate, trade/value date, status |
| `hedge_allocations` | კლიენტებზე განაწილება | hedge_id, request_id, company_id, amount, rate, fee, status |
| `settlements` | ანგარიშსწორება | allocation_id, due_date, amount, currency, bank_ref, status |
| `approvals` | 4-eye | entity_type, entity_id, step, required_role, status, actor_id |
| `audit_log` | append-only audit | actor, company_id, action, entity, before/after, ip, request_id, prev_hash, hash |
| `rate_snapshots` / `rate_values` | NBG კურსების ისტორია | rate_date, source, code, quantity, rate, diff |
| `job_runs` | ფონური jobs | job_name, status, started/finished, attempt, detail, error |

**ინვარიანტები:** `Σ invoice_lines + tax = invoice.computed_total`; `Σ obligations = invoice.total`; `hedged_amount <= amount`; `net = gross - hedged`; `Σ allocations = hedge.notional`; `hedges.approved_by <> executed_by`; `(company_id, supplier_tax_id, invoice_number)` unique; ყველა tenant query `company_id`-ით.

**მრავალკომპანიიანობა:** PostgreSQL RLS `company_id = current_setting('app.company_id')::uuid`; `FORCE ROW LEVEL SECURITY`; repository ყოველ ტრანზაქციაში აყენებს `app.company_id`/`app.user_id`; platform desk იყენებს ცალკე როლს `BYPASSRLS`-ით და audit-ს.

### 3.5 ავტორიზაცია და როლები

**ორი დონე:**
- `users.platform_role`: `none`, `content_editor`, `analyst`, `dealer`, `compliance`, `super_admin`, `bank_partner`.
- `company_members.role`: `company_admin`, `company_user`, `company_viewer`.

**4-eye:** კლიენტში `company_user` ქმნის → `company_admin` ამტკიცებს; დესკზე `analyst`/`dealer` ამზადებს → `compliance`/`super_admin` ამტკიცებს → სხვა ასრულებს. `executed_by <> approved_by` DB check + trigger. თვითდადასტურება აკრძალულია ყველგან.

**KYC:** რეგისტრაციის დოკუმენტი, UBO ≥25%, დირექტორები, sanctions/PEP screening; `approved`-მდე rate lock/hedge მიუწვდომელია; re-KYC 12/24/36 თვე.

**Session:** 30 დღე კლიენტს, 8 საათი desk/admin-ს; HttpOnly/Secure/SameSite=Lax; execution-ის წინ re-auth; 2FA staff-ზე.

### 3.6 Document pipeline

```
presigned PUT (≤25 MB) → quarantine bucket → magic bytes + caps
→ ClamAV + YARA → classify: pdf_text | pdf_scan | xlsx | csv | image
→ text layer? (≥120 chars/page) → pdfjs spans (text+bbox+offset)
     └ no → OCR 300 dpi (Tesseract kat+eng+rus) → spans
→ layout/table parse → LLM: field → span_id → resolver: span.text → typed value
→ validators + confidence → auto | review | reject
→ human confirm (4-eye) → canonical invoice + version snapshot
```

**LLM-ის საზღვარი:** output მხოლოდ `{field, span_id, page}`; რიცხვითი literal აკრძალულია `page`-ის გარდა; ყველა `span_id` უნდა ეკუთვნოდეს იმავე დოკუმენტს; `span.text`-იდან რიცხვს კოდი კითხულობს. `stated_total` და `computed_total` ცალკე; კანონიკურია მხოლოდ `computed_total` და მხოლოდ თუ სხვაობა ≤0.01. ვალიდატორები: line sum, VAT, date order, duplicate, supplier bank change, OCR density.

**Confidence:** `prior × source_quality × validator_multiplier`; ≥0.92 auto, 0.70–0.92 review, <0.70 manual; ინვოისის ქულა = კრიტიკული ველების მინიმუმი.

### 3.7 FX workflow

1. **Rate lock:** NBG — მხოლოდ reference, არა executable; bank quote — executable; lock period 1/7/14/30/60/90 დღე; `all_in_rate = (base + points) × (1 + spread_bps/10_000)`; `gel_amount = notional × all_in_rate`; reservation fee `max(notional × 0.0015, 150 GEL)`.
2. **Aggregation:** cut-off 14:00; batch `(currency, tenor bucket)` 0–30/31–90/91–180/181–365; batch ≥250k USD eq; 4 ბანკი, deadline 90 წთ, მინიმუმ 2 quote.
3. **Quote normalization:** `all_in_gel_per_unit = normalize(raw_rate, convention) + fee/notional`; `raw_rate`, `raw_convention`, `raw jsonb` ინახება; unit tests ყოველ კონვენციაზე.
4. **Best execution:** `0.70×rate + 0.15×fee + 0.15×credit` (min-max ნორმალიზაცია); წონები კონფიგურირებადი, audit-ში version-ით.
5. **Allocation:** pro-rata + **largest remainder**, tie-break ადრეული `value_date`; ყველა იღებს ერთ `executed_rate`-ს; ნაწილობრივი fill — P1 (≤7d) → P2 (≤30d) → P3, tier-ის შიგნით pro-rata.
6. **Settlement:** 3-way match ბანკის confirmation ↔ hedge ↔ allocation ↔ ledger; break >2 საბანკო დღე → alert + block execution.

### 3.8 ფონური jobs და NBG

`pg-boss` queues: `document.extract`, `document.ocr`, `rates.refresh`, `exposure.recompute`, `allocation.reconcile`, `quote.expire`, `settlement.remind`, `email.send`, `audit.verify`, `cleanup`.

**NBG:** JSON (10s) → SOAP `services.nbg.gov.ge` (15s) → ბოლო ცნობილი snapshot. ვალიდაცია: 6 კოდი, rate > 0, თარიღი არა მომავალში/7 დღეზე ძველი, გადახრა ≤15%. **Self-heal:** თუ snapshot 12 საათზე ძველია, read აგზავნის `rates.refresh`-ს (`singletonKey`) და აბრუნებს ბოლო კურსს; 26 საათი წარმატებული run-ის გარეშე — alert.

### 3.9 Deployment

- VPS 8 vCPU/16 GB/160 GB NVMe, Ubuntu 24.04, Docker 27, Dokploy; `web` 2 replica, `worker` 512 MB, `ocr` 2 vCPU/3 GB, `postgres` 17 4 GB.
- `output: 'standalone'`, non-root, `HEALTHCHECK /api/health`.
- Migrations: `drizzle-kit generate` → SQL review → `drizzle-kit migrate`; expand → deploy → contract; deploy-მდე `pg_dump`.
- Backups: daily 03:00 `pg_dump -Fc` → `age` → R2; 30 daily/12 weekly/12 monthly; restore drill თვეში; RPO 24h, RTO 60m.
- Staging `staging.derivative.ge`, ცალკე DB, ანონიმიზებული მონაცემები, basic-auth + noindex.

---

## 4. დიზაინ-სისტემა

### 4.1 მიმართულება

**Dark Cinema → deal desk**: იგივე მელანი `#0C0E14` და ოქრო `#D4A574`, მაგრამ terminal-ის დისციპლინით — ცხრილები, hairline-ები, mono ციფრები, ნულოვანი დეკორაცია. საჯარო გვერდები — editorial/Decide-Learn; დესკი — Operate; კალკულატორები — Compare.

**Signature:** **Deal ticket** — მუდმივი ID (`HX-2026-0142`) და 7-ეტაპიანი rail: `DRAFT → SUBMITTED → RFQ → QUOTES → APPROVED → EXECUTED → SETTLED`, რომელიც domain-ის 12 სტატუსის ვიზუალური projection-ია. მეორე signature — **provenance mark**: ყოველ თანხას აქვს წყარო (დოკუმენტი, გვერდი, ველი, დამადასტურებელი, დრო).

### 4.2 Tokens

| ჯგუფი | მნიშვნელობები |
|---|---|
| ფერი | `--paper #0C0E14`, `--surface #13161F`, `--surface-2 #1B1F2A`, `--surface-3 #232833`, `--ink #F4F0E6`, `--ink-2 #C9C4B6`, `--ink-3 #9A9484`, `--accent #D4A574`, `--accent-hover #E3B98C`, `--gain #7FB89A`, `--loss #C97B7B`, `--warn #D9A05B`, `--info #93A7BD`, `--line #262A36` |
| ტიპოგრაფია | display: **Fraunces + Noto Serif Georgian**; body/UI: **Outfit + Noto Sans Georgian**; mono: **IBM Plex Mono**; `tabular-nums` ყოველთვის |
| ზომები | საჯარო `clamp()` 40→76 / 32→54 / 24→36; desk ფიქსირებული 20/16/15/13/12/11px |
| spacing | 4·8·12·16·20·24·32·40·48·64·96; desk row 44, header 32, cell 12; sidebar 240/64; topbar 56 |
| radii | 2px input/badge, 4px panel/ticket, 8px modal, 999px pill |
| motion | micro 120ms, UI 180ms, pop 240ms, section 480ms; `cubic-bezier(.16,1,.3,1)`; reduced-motion → 0.01ms |
| z-index | canvas -1, base 0, sticky 30, nav 40, dropdown 50, overlay 60, modal 70, palette 75, toast 80, grain 100 |

### 4.3 ქართული ტიპოგრაფია

- ქართული x-height-ში ზის → display-ზე `[lang="ka"]` ~`1.07em`, line-height +0.06.
- იტალიკა მხოლოდ ლათინურზე; ქართული აქცენტი = `--accent` + weight 600 (არა synthetic oblique).
- ქართულზე არასდროს უარყოფითი letter-spacing; uppercase მხოლოდ ლათინურისთვის; justify აკრძალულია.
- თანხები: ლათინური ციფრები, tabular nums, თხელი space გამყოფი, ვალუტა წინ (`$ 1 250 000.00`), არასდროს „1.2M"; კურსი 4 ათწილადი; spread bp-ში.
- თარიღები: ცხრილში `14.12.2026`, body-ში „14 დეკემბერი 2026"; გაცემა/ვადა/value date ცალკე label-ით.

### 4.4 კომპონენტები

**Chrome:** desk sidebar 240/64, topbar 56, command palette 640 (`⌘K`), public header 72, mobile drawer 100dvh, language switcher, breadcrumb, footer 4 columns.

**Money & data:** table (header 32, row 44, sticky header/first col, 50/page, virtualization >200), input/select/range 44px, amount cell (right-aligned, 13 mono, currency badge), date cell (absolute + relative), status pill (text + dot, 3 families), provenance mark, exposure strip (4 metrics, 72px, no cards), timeline (12 weeks × currency).

**Deal flow:** upload dropzone (160px, dashed), extraction review (55% preview / 45% fields, click → source span highlight), ticket rail (7 steps), rate-lock panel (18 mono, NBG ref, spread, countdown), request form, quotes table, allocation editor, confirm dialog (amount/rate/date as text + checkbox), audit trail.

**Public & feedback:** hero 7/5, service row (96px ledger, not cards), service card 2-up asymmetric, article card feature/wire, training prospectus, glossary term, calculator shell, button (44px, one primary per screen), form, alert/toast, empty/404, skeleton.

**AI-საზღვარი ვიზუალურად:** შემოთავაზებული — dashed underline + `AI` tag + `--ink-3`; დადასტურებული — ✓ + `--ink`; დაფიქსირებული — lock glyph + ოქრო. Request-ში მხოლოდ დადასტურებული; ჯამს server ითვლის.

### 4.5 გვერდები

- **საჯარო:** `/` (ticker → hero 7/5 → 4-ნაბიჯიანი rail → ვისთვის → 4 სიახლე → 3 ტრენინგი → CTA), `/services` + detail, `/news` + article (720px, 19/1.75, margin notes), `/trainings` + detail, `/glossary`, `/tools/*`, `/login`, `/register`, `/onboarding`.
- **კლიენტი:** `/app` (exposure strip → საჭიროებს ყურადღებას → 90-დღიანი timeline → ღია მოთხოვნები → აქტივობა), `/app/invoices` (dropzone + table), `/app/invoices/[id]` (preview + provenance fields + code checks), `/app/exposure`, `/app/rate-locks`, `/app/hedges`, `/app/hedges/[id]`, `/app/company/*`, `/app/settings`.
- **დესკი:** `/desk` (SLA queue), `/desk/inbox`, `/desk/companies/[id]`, `/desk/requests/[id]` (ticket + quotes + allocation + execution), `/desk/kyc`.
- **ბანკი:** `/bank/requests`, `/bank/requests/[id]`, `/bank/quotes`.
- **ადმინი:** `/admin/{news,services,trainings,glossary,media,companies,banks,users,kyc,audit,config}`; 2-pane editor KA/EN tabs.

### 4.6 Performance / a11y

- საჯარო: LCP ≤2.0s p75 mobile, INP ≤150ms, CLS ≤0.05, TTFB ≤400ms; JS ≤90KB gz.
- desk: shell ≤180KB gz; table virtualization >200 rows; no canvas/grain.
- **Canvas:** მხოლოდ საჯარო, 1 layer, DPR cap 1.5, 28 glyph <768 / 44 ≥, 30fps, pause hidden; desk-ში არა. **Blurred orbs:** ვშლით (performance + slop); ციფრული canvas რჩება როგორც user-requested signature.
- a11y: contrast ≥4.5:1, focus-visible, 44×44 targets, table semantics, `aria-label` სრული თანხით, keyboard `j/k/x/Enter/⌘K/Esc`, reduced-motion, 320px reflow.

---

## 5. ფაზური გეგმა

| Phase | რა შედის | Effort | Acceptance |
|---|---|---|---|
| **0. Public foundation + production fix** | monorepo, Next 15, tokens, საჯარო გვერდები, CMS (news/services/trainings/glossary), NBG pipeline, SEO/sitemap/RSS/OG, Docker/staging, backups; **NBG rates fix-ის deploy** | **8 დღე** | საჯარო საიტი ka/en; editor აქვეყნებს 60 წმ-ში; ყველა ძველი anchor 301; Lighthouse ≥90; staging + restore drill; NBG SOAP probe წარმატებული; production rates აღარ არის stale |
| **1. Auth + invoice → exposure** | better-auth, companies/members/invites, KYC upload/review, RLS, document upload (R2, ClamAV), PDF/Excel/OCR, deterministic templates, review UI, invoices/obligations, exposures, audit | **18 დღე** | 3 user როლებით; KYC-მდე lock/hedge დაბლოკილი; 30 ტესტ-ინვოისი (text PDF, scan, XLSX); field accuracy ≥90%; ყველა ჯამი ზუსტი 0.01-მდე; A ვერ ხედავს B-ს; timeline/exposure სწორი |
| **2. Rate lock + hedge + quotes + allocation** | rate locks, approvals/4-eye, quote batches, bank portal, hedge execution, allocations, client acceptance, settlements, notifications | **18 დღე** | 3 მოთხოვნა → 2 approval → 3 კოტირება → hedge → allocate 3 კლიენტზე; ჯამი == notional; `executed_by != approved_by`; TTL 30–240 წთ; acceptance ცვლის exposure-ს; reminder; audit chain |
| **3. Payments/reporting/integrations** | საკომისიო, statements (PDF/CSV), bank confirmation ingestion, accounting export, partner API/webhooks, load tests, hardening | **12 დღე** | idempotent payment; statement სწორი; confirmation reconciliation; 50 concurrent API; webhook signature; restore <60m; OWASP/tenant checklist |

**სულ: 56 დღე + 20% buffer ≈ 67 დღე (~14 კვირა).** ერთი full-stack დეველოპერით ~13–14 კვირა; ორით (backend/document + frontend/desk) ~8–9 კვირა. OCR spike 3–5 დღე Phase 1-ის დასაწყისში, რეალური ინვოისების corpus-ით.

---

## 6. რისკები და ღია გადაწყვეტილებები

| # | რისკი/კითხვა | გავლენა | Mitigation / პასუხისმგებელი |
|---|---|---|---|
| 1 | **ლიცენზირება/AML სტატუსი** — საჭიროა NBG-ის ლიცენზია თუ AML ანგარიშვალდებული პირის რეგისტრაცია? | კრიტიკული | იურისტის დასკვნა Phase 1-მდე; agent/broker მოდელი |
| 2 | **ბანკების მზაობა** — 3–4 ბანკი მოაწერს quote/execution terms-ს? | კრიტიკული | BD კვირა 1–4; email/Excel RFQ fallback |
| 3 | **OCR სიზუსტე ქართულ/რუსულ სკანებზე** | მაღალი | 400 dpi retry, template library, manual entry, 20-ინვოისიანი spike |
| 4 | **LLM რიცხვითი შეცდომა** | კრიტიკული | span-only, Zod, `TOTAL_MISMATCH`, 4-eye, no write tools |
| 5 | **Tenant leak** | კრიტიკული | RLS + repository guard + cross-tenant e2e + pen-test |
| 6 | **4-eye-ის გვერდის ავლა** | კრიტიკული | DB trigger, role separation, re-auth, audit alert |
| 7 | **NBG ბლოკირება** | მაღალი | JSON→SOAP fallback, last-known-good, 26h alert |
| 8 | **მონაცემთა რეზიდენტობა** — EU თუ საქართველო? | მაღალი | იურისტი + ინფრა გადაწყვეტილება Phase 0-ში |
| 9 | **ერთი VPS** | დაბალი/მაღალი | offsite backup, restore drill, runbook, RTO 60m |
| 10 | **ადოფცია** — კომპანიები დაბრუნდებიან? | მაღალი | pilot 10 კომპანია, time-to-first-hedge <72h |

**დაწყებამდე გადასაწყვეტი:** (ა) principal თუ agent; (ბ) ვინ ასრულებს ჰეჯს და რა ლიცენზიით; (გ) ბანკების სია/credit lines; (დ) OCR self-hosted თუ cloud; (ე) დამტკიცების ზღვრები; (ვ) retention პოლიტიკა.

---

## 7. რა კეთდება პირველ რიგში

1. **Production NBG fix** — ლოკალური ბრენჩი `fix/nbg-rates-fallback` მზადაა (SOAP fallback + self-heal). ეს არის ერთადერთი live ხარვეზი: კურსები გაყინულია 2026-11-12-დან. საჭიროა merge/deploy.
2. **Tenant + RLS + audit ფონდი** — ყველა ფინანსური ცხრილი ამაზე დგას.
3. **Document pipeline + human confirmation** — პროდუქტის ბირთვი და ყველაზე გრძელი რისკი.
4. **Exposure-ის მათემატიკა** — `decimal.js`, obligations → buckets; თუ ეს არასწორია, ყველა hedge/allocation არასწორია.
5. **Approval + 4-eye ძრავი** — ჰეჯის პირველ write-ამდე.
6. **საჯარო საიტი + NBG** — Phase 0-ში პარალელურად.

---

## 8. Phase 0-ის პირველი კონკრეტული ნაბიჯები

1. `pnpm` monorepo-ს ჩონჩხი: `apps/web`, `apps/worker`, `apps/ocr`, `packages/{db,core,documents,config}`.
2. `packages/db` — Drizzle schema-ს პირველი ჭრილი: `companies`, `users`, `company_members`, `audit_log`, `rate_snapshots`, `rate_values`, `news`, `services`, `trainings`, `glossary`, `media`.
3. `apps/web` — Next.js 15 + `next-intl` + design tokens + საჯარო layout; არსებული კონტენტის გადატანა.
4. `packages/core` — `Money` value object, `decimal.js`, NBG rate parser (JSON→SOAP fallback), exposure/ allocation unit tests.
5. `apps/worker` — `rates.refresh` job + pg-boss + healthcheck.
6. Docker/Dokploy staging + Postgres + R2 bucket + backups.
7. CI: typecheck, lint, unit tests, build, migration check.

**პირველი demo (Phase 0-ის ბოლოს):** საჯარო საიტი ახალ Next.js-ზე, ქართული/ინგლისური, CMS-იდან გამოქვეყნებული სიახლე, ცოცხალი NBG კურსები, ძველი URL-ების 301 რედირექტები, staging-ზე გაშვებული.
