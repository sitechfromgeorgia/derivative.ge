# derivative.ge — B2B FX ჰეჯირების ბირთვი: დომენური არქიტექტურა

**ვერსია 1.0 · 2026-12-14 · მხოლოდ გეგმა** (კოდი არ იცვლება, deploy არ ხდება)
**ეყრდნობა:** `00-brief.md`, `02-architecture.md` (Next.js 15 + PostgreSQL 17 + Drizzle + better-auth)

## 0. სამსტრიქონიანი შეჯერება

- **რა შენდება:** ინვოისიდან ჰეჯამდე ოპერაციული ბირთვი — ატვირთვა/ამოღება, ექსპოზიციის timeline, კურსის დაფიქსირება, ჰეჯის მოთხოვნა, ბანკების კოტირება, execution და allocation.
- **მიდგომა:** **span-anchored extraction** — LLM მიუთითებს მხოლოდ ტექსტის ფრაგმენტზე (`span_id`) და რიცხვს არასდროს აბრუნებს; რიცხვს კითხულობს და ამოწმებს კოდი. ფული `numeric` + `decimal.js`, ledger append-only, audit hash-chain. პლატფორმა MVP-ში **აგენტია (broker), არა principal**.
- **სარისკო დაშვება:** ბანკები მიიღებენ 250k USD-ეკვივალენტზე მეტ აგრეგირებულ მოთხოვნას email/Excel RFQ-ით, API-ს გარეშე. თუ არა — Phase 2 გადაიწევს და MVP მხოლოდ საკუთარი ლიკვიდობით იმუშავებს.

### 0.1 ხუთი გადაწყვეტილება, რომლის შეცვლა ახლა იაფია

| # | გადაწყვეტილება | არჩეული | ალტერნატივა | ფასი მოგვიანებით |
|---|---|---|---|---|
| 1 | LLM-ის როლი | მხოლოდ `span_id` + field name | პირდაპირი value extraction | 3–4 კვირა rework + ყველა ინვოისის ხელახალი ვალიდაცია |
| 2 | ფულის ტიპი | `numeric(20,6)` + `decimal.js` | integer minor units | მიგრაცია ყველა ცხრილზე; minor units ვერ უძლებს FX-ის წილად პრეციზიას |
| 3 | პლატფორმის როლი | აგენტი, შემოსავალი spread-იდან | principal | ლიცენზია, კაპიტალი, risk desk — 6+ თვე |
| 4 | Allocation | pro-rata + largest remainder | ხელით | დავები კლიენტებთან, audit-ის გაუმჭვირვალობა |
| 5 | ბანკის RFQ | email + Excel (Phase 2) | API-first | 8–10 კვირა თითო ბანკზე |

## 1. Actors და user journey

### 1.1 Actor map

| Actor | Scope | უფლებები | აკრძალულია |
|---|---|---|---|
| Company user (finance) | 1 კომპანია | ატვირთვა, draft, მოთხოვნის შექმნა | დადასტურება ≥50k GEL, IBAN-ის ცვლილება |
| Company admin | 1 კომპანია | members, entities, limits, bank accounts | თვითდადასტურება |
| Company approver | 1 კომპანია | მეორე თვალი ინვოისსა და lock-ზე | execution |
| Analyst | ყველა კომპანია | extraction-ის გადამოწმება, კორექცია reason-ით, batch | quote entry, execution, approval |
| Dealer | ყველა კომპანია | RFQ, quote entry, best execution, execution | საკუთარი quote-ის დამტკიცება |
| Risk / compliance | ყველა კომპანია | ლიმიტები, approval, KYC/AML, legal hold | execution |
| Bank / partner | 1 ბანკი | RFQ inbox, quote, confirmation | სხვა კლიენტების მონაცემები |
| Super admin | პლატფორმა | staff, roles, config | ფინანსური ტრანზაქცია (break-glass 2 პირით) |

`memberships.role` (კლიენტი) და `users.staff_role` (პლატფორმა) ცალკეა; კონტენტის საიტის `user/editor/admin` როლები უცვლელია. ერთი user შეიძლება იყოს რამდენიმე კომპანიის წევრი — ამიტომ ყველა query იფილტრება `company_id`-ით.

### 1.2 კომპანიის journey

| # | ნაბიჯი | Actor | სისტემა | შედეგი | SLA |
|---|---|---|---|---|---|
| 0 | რეგისტრაცია / KYB + IBAN | company admin | KYC case, sanctions, IBAN callback | `status=active` | 1–3 დღე |
| 1 | ინვოისის ატვირთვა | company user | ingest pipeline | `needs_review` | p95 45 წმ |
| 2 | დადასტურება | user + approver | validators, versions | `confirmed` | 2–10 წთ |
| 3 | Timeline / exposure | system | exposure engine | კვირის/თვის ხედი | real-time |
| 4 | კურსის დაფიქსირება | company admin | rate lock | `locked`, all-in rate | წამები |
| 5 | ჰეჯის მოთხოვნა | company user | aggregation queue | `submitted` | წამები |
| 6 | აგრეგაცია / RFQ | dealer | batch, RFQ | `quotes_received` | 90 წთ |
| 7 | დამტკიცება | risk officer | 4-eye | `approved` | 30 წთ |
| 8 | Execution + allocation | dealer, system | hedge record, allocation | `executed → allocated` | 1–2 სთ |
| 9 | ანგარიშსწორება | ბანკი + system | settlement, ledger | `settled` | T+0…T+2 |
| 10 | მიწოდებელზე გადახდა | company user | payment calendar | `paid → archived` | ვადამდე |

**რიტმი:** 09:30 exposure review · 11:00 RFQ window (სამ/ხუთ) · 14:00 cut-off · 17:30 reconciliation.

## 2. Invoice ingestion pipeline

### 2.1 ნაკადი

```
presigned PUT (≤25 MB) → quarantine bucket → magic bytes + caps
  → ClamAV + YARA → classify: pdf_text | pdf_scan | xlsx | csv | image
  → text layer? (chars/page ≥120) ─ yes → pdfjs spans (text+bbox+offset)
        └ no → OCR 300 dpi (Tesseract kat+eng+rus) → spans
  → layout/table parse → LLM: field → span_id → resolver: span.text → typed value
  → validators + confidence → auto | review | reject
  → human confirm (4-eye) → canonical invoice + version snapshot
```

**Failure handling:** ინფიცირებული → quarantine (კლიენტს არ ეჩვენება); დაშიფრული PDF → `ENCRYPTED_PDF`; OCR density <40 → 400 dpi retry ×2; invalid schema → run reject ×2; parse fail → field reject → manual entry. ყოველი ეტაპი idempotent-ია `document_id + stage` გასაღებით, ამიტომ retry დუბლიკატს არ ქმნის.

### 2.2 LLM-ის რიცხვითი შეცდომების აღკვეთა

**LLM არ აბრუნებს არც რიცხვს, არც თარიღს, არც ვალუტას** — მხოლოდ მითითებას წინასწარ ამოღებულ ტექსტურ ფრაგმენტზე:

```json
{ "fields": [
  { "field": "invoice_number", "span_id": "sp_8f21", "page": 1 },
  { "field": "due_date",       "span_id": "sp_b044", "page": 1 },
  { "field": "total",          "span_id": "sp_a913", "page": 1 } ],
  "line_items": [{ "qty_span_id": "sp_c103", "unit_price_span_id": "sp_c104",
                   "line_total_span_id": "sp_c105" }] }
```

გაშვებამდე კოდი ამოწმებს: ყველა `span_id` არსებობს და ეკუთვნის ამავე დოკუმენტს; payload-ში არ არის რიცხვითი literal `page`-ის გარდა; სქემა ვალიდურია. დარღვევა = run უარყოფილია მთლიანად.

```ts
const span = await spans.byId(f.span_id, { documentId: doc.id }); // FK + tenant scope
const val  = money.parse(span.text.slice(0, 200), invoice.currency); // "12 400,50" → 12400.50
if (!val) throw new FieldRejected('PARSE_FAILED', { spanId: span.id });
```

`span.text_hash` ინახება ველთან — დადასტურების შემდეგ მტკიცდება, რომ მნიშვნელობა ზუსტად ამ ტექსტიდანაა.

**ორი ჯამი:** `stated_total` (დოკუმენტზე დაწერილი) და `computed_total` (სტრიქონებიდან კოდით გამოთვლილი) ცალკე სვეტია. კანონიკურია მხოლოდ `computed_total`, და მხოლოდ თუ სხვაობა ≤0.01; თორემ `TOTAL_MISMATCH` → ბლოკირება. გამოგონილი ჯამი ფიზიკურად ვერ ხვდება ბაზაში.

| ვალიდატორი | შემოწმება | ქმედება |
|---|---|---|
| `LINE_SUM_MISMATCH` | Σ line_total ≠ subtotal | confirm აკრძალული |
| `TOTAL_MISMATCH` | computed ≠ stated (±0.01) | ბლოკირება |
| `VAT_MISMATCH` | tax ≠ taxable × rate (±0.02) | ბლოკირება |
| `DATE_ORDER` / `DATE_IMPLAUSIBLE` | due<issue / tenor>365d | ბლოკირება / warning |
| `DUPLICATE_EXACT` | fingerprint collision | ატვირთვა უარყოფილია |
| `DUPLICATE_FUZZY` | supplier + ±1% + ±3 დღე | reason + approver |
| `SUPPLIER_BANK_CHANGED` | IBAN ≠ master | callback + 24სთ cooling |
| `OCR_LOW_DENSITY` | chars/page <40 | manual entry |

`SUPPLIER_BANK_CHANGED` ყველაზე ძვირი კონტროლია: ინვოისის სხვა ანგარიშზე გადამისამართება (BEC fraud) ყველაზე ხშირი ზარალია B2B გადახდებში — საჭიროა დამოუკიდებელი არხი, ორი თვალი და 24-საათიანი შეჩერება.

**Supplier matching:** tax_id exact → დასახელება `pg_trgm` similarity ≥0.85 → manual; უცნობი supplier იქმნება draft-ად და მეორე თვალით მტკიცდება. დამთხვევის ქულა ინახება ველთან ერთად, რომ მოგვიანებით დადასტურდეს, რომელი ჩანაწერი დაუკავშირდა.

### 2.3 Confidence და ვერსიები

`confidence = prior(field) × source_quality × validator_multiplier` (3 ნიშანი). `source_quality`: text layer 1.00 · OCR 300 dpi 0.85 · 200 dpi 0.70 · photo 0.55. `prior`: total 0.99 · number 0.95 · dates 0.90 · supplier 0.85. `validator`: pass 1.0 · warning 0.7 · fail 0.0.

ზღვრები: **≥0.92** ავტო-შევსება · **0.70–0.92** review · **<0.70** manual. ინვოისის ქულა = **კრიტიკული ველების მინიმუმი**, არა საშუალო — საშუალო მალავს ერთ კატასტროფულ ველს.

ყოველი ცვლილება ქმნის `invoice_versions` ჩანაწერს (`snapshot`, `actor`, `reason_code`); `invoices.version` იზრდება, optimistic lock იცავს კონფლიქტს (`409 VERSION_CONFLICT`).

## 3. Domain მოდელი (PostgreSQL 17 + Drizzle)

**კონვენციები:** UUID PK; დრო `timestamptz` UTC, კალენდარი `date`; ფული `numeric(20,6)`, კურსი `numeric(20,10)`, confidence `numeric(4,3)`; **არც ერთი `real`/`double precision` ფინანსურ სვეტში**; `company_id` ყველა ბიზნეს ცხრილში (RLS + index prefix); ფინანსური ჩანაწერი არასდროს იშლება.

| Enum | მნიშვნელობები |
|---|---|
| `company_status` | `pending_kyc`, `active`, `suspended`, `closed` |
| `member_role` / `staff_role` | `owner…viewer` / `analyst`, `dealer`, `risk_officer`, `compliance_officer`, `super_admin` |
| `invoice_status` | `uploaded`, `scanning`, `parsing`, `needs_review`, `confirmed`, `scheduled`, `partially_paid`, `paid`, `disputed`, `rejected`, `archived` |
| `rate_lock_status` | `quoted`, `locked`, `partially_used`, `used`, `expired`, `cancelled` |
| `hedge_request_status` | `draft`, `submitted`, `aggregated`, `rfq_sent`, `quotes_received`, `repricing_required`, `approved`, `executed`, `allocated`, `settled`, `closed`, `cancelled` |
| `instrument` | `forward`, `option`, `swap`, `spot` |

| ცხრილი | საკვანძო ველები | ინდექსი / constraint |
|---|---|---|
| `companies` | legal_name, reg_number, tax_id, base_currency, status, kyc_status, credit_limit_gel | `uq(reg_number,country)` |
| `legal_entities` | company_id, tax_id, address, default_currency, invoice_email_token | `uq(company_id,tax_id)` |
| `users` | better-auth id, email, phone, locale, staff_role, mfa_enabled | `uq(email)` |
| `memberships` | user_id, company_id, role, scope_all_entities, approval_limit_gel | `uq(user_id,company_id)` |
| `invoices` | company_id, entity_id, supplier_id, number, issue/due date, currency, stated_total, computed_total, paid_amount, status, fingerprint, version | `uq(company_id,fingerprint)`, `idx(company_id,status,due_date)`, CHECK due≥issue |
| `invoice_lines` | invoice_id, line_no, description, qty, unit_price, line_total, tax_rate, tax_amount | `uq(invoice_id,line_no)`, CHECK qty>0 |
| `invoice_documents` | invoice_id, document_id, role, page_from/to | `idx(invoice_id)` |
| `documents` | kind, storage_key, sha256, mime, size, pages, virus_status, retention_until, legal_hold | `uq(company_id,sha256)` |
| `document_spans` | document_id, page, char_start/end, bbox, text, text_hash | `idx(document_id,page)` |
| `extraction_runs` | document_id, engine, llm_model, prompt_version, status, tokens, cost_usd, raw | `idx(document_id,created_at)` |
| `extraction_fields` | run_id, field_name, span_id, parsed_value, confidence, validators[], corrected_value/reason | `uq(run_id,field_name,span_id)` |
| `invoice_versions` | invoice_id, version, snapshot, actor_id, reason_code | `uq(invoice_id,version)` |
| `exposures` | entity_id, currency, bucket_start/end, gross_payable, gross_receivable, net_amount, gel_indicative, locked_gel, unhedged, rate_used, version | `uq(entity,currency,bucket_start)` |
| `payment_calendar` | invoice_id, due_date, value_date, currency, amount, status, priority | `idx(company_id,value_date,status)` |
| `rate_locks` | reference, currency, notional, used_amount, source, base_rate, points, spread_bps, all_in_rate, fee_gel, expires_at, status | `uq(reference)`, CHECK used≤notional |
| `hedge_requests` | company_id, currency, notional, tenor, value_date, max_rate, status, batch_id, priority | `idx(company_id,status,value_date)` |
| `hedge_request_items` | request_id, invoice_id, amount, due_date, rate_lock_id | `uq(invoice_id) where active` — ორმაგი ჰეჯის აკრძალვა |
| `bank_quotes` | rfq_id, bank_id, instrument, raw_rate, raw_convention, all_in_rate, fee_gel, value_date, credit_days, validity, raw | `idx(rfq_id,all_in_rate)` |
| `quote_legs` | quote_id, leg_no, leg_type, value_date, rate, amount | `uq(quote_id,leg_no)` |
| `hedges` | batch_id, bank_id, quote_id, instrument, notional, executed_rate, trade/value date, status, bank_ref | `uq(bank_id,bank_ref)` |
| `hedge_allocations` | hedge_id, company_id, request_id, amount, rate, gel_amount, method, status | `uq(hedge_id,request_id)`, CHECK amount>0 |
| `settlements` | hedge_id, allocation_id, direction, amount, value_date, bank_ref, status, matched_at | `uq(bank_ref)` |
| `audit_events` | actor, company_id, action, entity, before/after, ip, request_id, prev_hash, hash | `uq(hash)`, `idx(company_id,created_at)` |
| `notifications` | user_id, channel, template, payload, status, sent_at | `idx(user_id,status)` |
| `integrations` | company_id, kind, config, secret_ref, status, last_sync_at | `uq(company_id,kind)` |

დამატებით: `suppliers`, `supplier_bank_accounts`, `bank_partners`, `hedge_batches`, `rfqs`, `ledger_entries`, `kyc_cases`, `lock_consumptions`.

```ts
export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  legalEntityId: uuid('legal_entity_id').notNull().references(() => legalEntities.id),
  invoiceNumber: text('invoice_number').notNull(),
  issueDate: date('issue_date').notNull(),
  dueDate: date('due_date').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  statedTotal: numeric('stated_total', { precision: 20, scale: 6 }).notNull(),
  computedTotal: numeric('computed_total', { precision: 20, scale: 6 }),
  status: invoiceStatusEnum('status').notNull().default('uploaded'),
  fingerprint: char('fingerprint', { length: 64 }).notNull(),
  version: integer('version').notNull().default(1),
}, (t) => [
  uniqueIndex('invoices_fingerprint_uq').on(t.companyId, t.fingerprint),
  index('invoices_status_due_idx').on(t.companyId, t.status, t.dueDate),
  check('ccy_iso', sql`${t.currency} ~ '^[A-Z]{3}$'`),
]);
```

**ბაზის დონეზე:** `Σ allocations = hedge.notional` (deferred trigger `status='allocated'`); `Σ lines + tax = computed_total`; `Σ debit = Σ credit` თითო transaction-ზე; ერთი ინვოისი ერთ აქტიურ მოთხოვნაში; `settlements.bank_ref` უნიკალური.

## 4. State machines

| Invoice: From → To | ვინ | Guard | Side effect |
|---|---|---|---|
| `uploaded → scanning` | system | MIME/ზომა | AV job |
| `scanning → parsing` | system | clean | OCR/parse |
| `parsing → needs_review` | system | schema valid ან retry ამოწურა | fields + confidence |
| `needs_review → confirmed` | user/admin | validators pass, no duplicate; 2nd approver თუ ≥50k ან ახალი supplier ან conf<0.80 | version, payment_calendar |
| `confirmed → scheduled` | system | due_date მომავალში | exposure recompute |
| `scheduled → partially_paid → paid` | system | settlement match | ledger |
| `paid → archived` | system | 90 დღე, legal_hold=false | retention timer |

განშტოებები: `scanning → rejected` (ინფიცირებული), `parsing → needs_review` (failed → ცარიელი ფორმა), `confirmed/scheduled → disputed`, `needs_review → rejected`.

| Hedge request: From → To | ვინ | Guard |
|---|---|---|
| `draft → submitted` | company user | ≥1 ინვოისი, notional=Σ items, max_rate, KYC active |
| `submitted → aggregated` | system | cut-off გავიდა, locks valid |
| `aggregated → rfq_sent` | dealer | batch ≥250k USD eq, ≥3 ბანკი |
| `rfq_sent → quotes_received` | dealer/system | ≥2 quote |
| `quotes_received → approved` | dealer + risk (4-eye) | best all-in ≤ max_rate |
| `quotes_received → repricing_required` | system | best > max_rate → კლიენტს |
| `approved → executed` | dealer | ბანკის confirmation |
| `executed → allocated` | system + risk | Σ allocations = notional |
| `allocated → settled → closed` | system | 3-way match, T+2 |
| `submitted…approved → cancelled` | admin/risk | penalty 0.25% თუ უკვე aggregated |

**Rate lock:** `quoted → locked` (company admin; fee ან credit line, 4-eye >200k GEL ან >30 დღე) → `partially_used → used` (system, allocation-ზე) · `locked → expired` (system job, `expires_at < now()`) · `locked → cancelled` (risk officer) · `expired → ახალი lock` (`replaces_id`).

| 4-eye ქმედება | ზღვარი | 1-ლი | მე-2 |
|---|---|---|---|
| ინვოისის დადასტურება | ≥50k GEL / ახალი supplier | finance | approver |
| რიცხვითი კორექცია | ნებისმიერი | analyst | company admin |
| Rate lock | >200k GEL ან >30d | admin | risk |
| Quote-ის შერჩევა / execution | ნებისმიერი | dealer | risk |
| Allocation-ის გაშვება | ნებისმიერი | analyst | risk |
| IBAN-ის ცვლილება | ნებისმიერი | admin | compliance + callback |

თვითდადასტურება აკრძალულია ყველგან.

## 5. Exposure და timeline

```
gross_payable  = Σ confirmed ინვოისი due_date ∈ bucket
net_amount     = gross_payable − credit notes − receivables
gel_indicative = net_amount × NBG_rate(computation_date)
unhedged       = net_amount − Σ allocation.amount
```

**ნეტირება მხოლოდ ერთი entity-ის, ერთი ვალუტის შიგნით.** EUR payable არასდროს ნეტირდება USD receivable-თან; ჯგუფის ხედი მხოლოდ ჩვენებისთვისაა. `value_date = due_date + საბანკო დღეების ცვლა`; ორივე თარიღი ცალკე ინახება — ესაა `DATE_CONFLICT`-ის წყარო.

ბაკეტები: ISO კვირა (ოპერაციული ჰეჯირება) და თვე (ბიუჯეტი). 13-კვირიანი forecast-ის ორი ფენა — `committed` (confirmed) და `expected` (proforma/PO) — არასდროს ერევა ერთ რიცხვში.

| ვალუტა | Net | NBG | GEL | წილი |
|---|---:|---:|---:|---:|
| USD | 1,240,000.00 | 2.7000 | 3,348,000.00 | 64.8% |
| EUR | 380,000.00 | 2.8500 | 1,083,000.00 | 20.9% |
| TRY | 2,500,000.00 | 0.0780 | 195,000.00 | 3.8% |
| CNY | 900,000.00 | 0.3750 | 337,500.00 | 6.5% |
| GBP | 60,000.00 | 3.4200 | 205,200.00 | 4.0% |
| **სულ** | | | **5,168,700.00** | 100% |

Rate shock: **+5% = 258,435 GEL · +10% = 516,870 GEL · +20% = 1,033,740 GEL**. +20%-ზე coverage <40% → escalation.

**დუბლიკატები:** `fingerprint = sha256(company_id | supplier_tax_id | normalized_number | issue_date | currency | stated_total)`. ზუსტი დამთხვევა = ატვირთვა უარყოფილია ბმულით; fuzzy (supplier + ±1% + ±3 დღე + Levenshtein ≤2) = reason + approver. დუბლიკატი ვერ გახდება hedge item.

## 6. Rate lock და ფასწარმოება

კურსის დაფიქსირება = კლიენტი იღებს უფლებას იყიდოს კონკრეტული notional წინასწარ განსაზღვრულ **all-in GEL rate**-ზე ვადის განმავლობაში; reservation fee არ უბრუნდება. სავალდებულო lock მხოლოდ მაშინ, როცა ბანკის forward-ით უკვე დაფარულია.

| წყარო | Executable | ვადა | გამოყენება |
|---|---|---|---|
| `nbg` | **არა** | დღიური ~17:00 | მხოლოდ reference/შეფასება |
| `bank` | კი | spot 15–60 წთ, forward EOD | lock, execution |
| `internal` | Phase 3 | კონფიგურირებადი | მხოლოდ treasury approval |

**NBG-ის კურსი არასდროს არის execution rate** — UI-ში ეწერება `reference`, არა `available`.

```
all_in_rate = (base_rate + forward_points) × (1 + spread_bps/10,000)
gel_amount  = notional × all_in_rate
reservation = max(notional × 0.0015, 150 GEL)
```

100,000 USD, 90 დღე, base 2.7000, points +0.0180, spread 45 bps:

| base+points | spread | all-in | GEL amount | spot-თან | fee |
|---:|---:|---:|---:|---:|---:|
| 2.7180 | ×1.0045 | **2.7302** | 273,023.10 | +3,023.10 (1.12%) | 150.00 |

**კლიენტის ეკრანზე:** all-in rate, GEL amount, fee, expiry, დარჩენილი notional და NBG-თან სხვაობა — ერთ ბლოკში, დადასტურებამდე.

Lock period 1/7/14/30/60/90 დღე; >90 მხოლოდ back-to-back forward-ით. ნაწილობრივი გამოყენება იწერება `lock_consumptions`-ში (append-only), არა `used_amount`-ის UPDATE-ად.

**რისკი:** ბანკის quote-ის გარეშე lock = პლატფორმა principal-ია და FX რისკს იღებს. Phase 1–2: ≤300k GEL eq ერთ კლიენტზე, ≤1.5M GEL eq ღია book, daily MtM, hard stop.

## 7. Hedge workflow

1. **Cut-off 14:00.** მოთხოვნები იჯგუფება `(currency, tenor bucket)`-ით: 0–30 / 31–90 / 91–180 / 181–365 დღე.
2. Batch იხსნება ≥**250k USD eq**-ზე; ნაკლები რჩება queue-ში.
3. RFQ — **4 ბანკი**, deadline **90 წთ**, მინიმუმ **2 quote**.
4. ინსტრუმენტი: forward default; swap — value date-ის აცდენაზე; option — Phase 3.

**ნორმალიზაცია:** ბანკები კოტირებენ `GEL/USD` ან `USD/GEL`, points ან all-in, fee ცალკე ან rate-ში. `all_in_gel_per_unit = normalize(raw_rate, convention) + fee/notional`, პლუს value-date adjustment. `raw_rate`, `raw_convention`, `raw jsonb` ინახება ორიგინალურად; ნორმალიზატორს აქვს unit tests ყოველ კონვენციაზე — ინვერსია (2.70 vs 0.37) სიდიდის რიგის შეცდომაა.

**Best execution:** `0.70×rate + 0.15×fee + 0.15×credit` (min-max ნორმალიზაცია); წონები კონფიგურირებადია და audit-ში ვერსიით ინახება. 500k USD, 90d:

| ბანკი | All-in | Fee | Credit | Total GEL | Score |
|---|---:|---:|---:|---:|---:|
| A | 2.7285 | 0 | 0 | 1,364,250.00 | **0.850** |
| B | 2.7302 | 500 | 30 | 1,365,600.00 | 0.559 |
| C | 2.7318 | 0 | 0 | 1,365,900.00 | 0.430 |
| D | 2.7340 | 0 | 60 | 1,367,000.00 | 0.300 |

A იმარჯვებს; D საუკეთესოა კრედიტით, მაგრამ score ამას არ „პატიობს“, სანამ `credit` წონა `rate`-ს არ გადააჭარბებს. best > `max_rate` → `repricing_required`; დილერს ლიმიტის გადაცილების უფლება არ აქვს.

**Allocation:** სრული fill — pro-rata + **largest remainder**, tie-break ადრეული `value_date`. ნაწილობრივი — P1 (≤7d) → P2 (≤30d) → P3, tier-ის შიგნით pro-rata. 10,000.00 USD სამ თანაბარ მოთხოვნაზე → **3,333.34 / 3,333.33 / 3,333.33**. Allocation არასდროს ცვლის კურსს — ყველა იღებს ჰეჯის `executed_rate`-ს (დისკრიმინაციის აკრძალვა).

**შერიგება:** 3-way match ბანკის confirmation ↔ hedge ↔ allocation ↔ ledger. Break types: `AMOUNT_MISMATCH`, `VALUE_DATE_MISMATCH`, `MISSING_CONFIRMATION`, `DUPLICATE_SETTLEMENT`, `UNALLOCATED_RESIDUAL`. ღია break >2 საბანკო დღე → alert + block execution იმ ბანკთან.

| არხი | Phase | + | − |
|---|---|---|---|
| Email + Excel | 2 | მუშაობს ყველა ბანკთან | manual, 30–60 წთ/RFQ |
| ბანკის portal | 2.5 | სტრუქტურირებული, audit | ბანკის რეგისტრაცია |
| REST/FIX/MT300 | 3 | STP | 8–10 კვირა/ბანკი |

ბანკის email-ით მიღებული confirmation გადის **იმავე ingestion pipeline-ზე**, რაც ინვოისი.

## 8. Deterministic რიცხვები

| წესი | დეტალი |
|---|---|
| აკრძალული | `number`, `parseFloat`, `toFixed`, `+` ფულზე, SQL `float8`; CI ამოწმებს `doublePrecision`-ის არარსებობას |
| არითმეტიკა | `decimal.js`, precision 34, `ROUND_HALF_UP`, ერთი `Money` value object |
| JSON | ფული string (`"12400.50"`), Zod regex `^-?\d{1,20}(\.\d{1,6})?$` |
| პრეციზია | GEL/USD/EUR/GBP/TRY/CNY 2; JPY 0; KWD 3 — ცხრილი `currencies`-ში |
| დამრგვალება | line=round(qty×price,6); tax=round(taxable×rate,2); total=Σ დამრგვალებული line+tax |
| FX | cross via GEL, rate 10 ნიშნით, დამრგვალება მხოლოდ საბოლოო გადასახდელზე |
| ტოლერანტობა | `max(0.01, 0.0005×expected)` |

Float-ის კლასიკა, რომელიც აქ აკრძალულია: `0.1+0.2 = 0.30000000000000004`; 100,000 ინვოისზე 0.01-იანი დრიფტი = 1,000 GEL შეურიგებელი სხვაობა.

**Immutable ledger:** `ledger_entries` (transaction_id, seq, account_code, debit, credit, currency, ref_type, ref_id) — მხოლოდ INSERT; კორექცია შემაბრუნებელი ჩანაწერით; `Σ debit = Σ credit` deferred trigger-ით. ყოველი hedge, fee, settlement და allocation იწერება ორ ანგარიშზე.

**შერიგება:** daily — exposure ↔ calendar ↔ ledger (სხვაობა >0.01 = break); per hedge — notional ↔ allocations ↔ settlements ↔ confirmation; monthly — კლიენტის statement და spread revenue.

## 9. Security და compliance

| Threat | ვექტორი | კონტროლი |
|---|---|---|
| Spoofing | მოპარული session | MFA staff-ზე, session revoke, bank IP allowlist |
| Tampering | თანხის შეცვლა | hash-chain audit, invoice versions, INSERT-only role |
| Repudiation | „არ დამიდასტურებია“ | e-sign + IP/UA + request_id |
| Disclosure | cross-tenant leak | RLS, `company_id` ყველა query-ში, signed URL 5 წთ |
| DoS | დიდი PDF / bulk | 25 MB, 50 გვერდი, 20 ატვირთვა/სთ/კომპანია, auth 5/60 წმ |
| Elevation | role bypass | `requireMembership()` ყოველ action-ში, არა middleware-ში |

**KYC/AML:** KYB (რეესტრის ამონაწერი, ბენეფიციარები ≥25%, დირექტორები), sanctions OFAC/EU/UN onboarding-ზე და daily delta, PEP + adverse media, re-KYC 12 თვეში მაღალი რისკისთვის. Monitoring: მოცულობა >3× კლიენტის 3-თვიანი საშუალო, მრავალი ინვოისი ერთ supplier-ზე, ქვეყნის რისკ-სკორი. ვადები და ფორმები საჭიროებს **სამართლებრივ დადასტურებას**; ეს დოკუმენტი იურიდიული დასკვნა არ არის.

| მონაცემი | ვადა | მექანიზმი |
|---|---|---|
| ფინანსური დოკუმენტები | 10 წელი | R2/S3 Object Lock (WORM), SSE |
| KYC | დასრულებიდან 5 წელი | encrypted, restricted role |
| Audit | 10 წელი | append-only + hash chain, ღამის ვერიფიკაცია |
| Logs | 90 დღე | PII redaction, IBAN/email აკრძალული |

TLS 1.3; AES-256-GCM at rest; **envelope encryption** — per-company DEK, KMS-wrapped; IBAN/tax_id field-level encryption; `legal_hold=true` ბლოკავს purge-ს.

**GDPR:** DPA ყველა subprocessor-თან, DSAR export/delete (legal retention-ის გარდა), EU data residency, 72-საათიანი breach notification. **e-sign/ISDA:** master agreement + confirmation Dropbox Sign-ით, click-wrap mandate audit-ით; ხელმოწერილი PDF ინახება `documents`-ში.

**წვდომა/აუდიტი:** RBAC + tenant scope; RLS `company_id = current_setting('app.company_id')::uuid`; `hash = sha256(prev_hash || canonical_json(event))`, ღამის ჯაჭვის ვერიფიკაცია, გაწყვეტაზე freeze. SoD: dealer ≠ approver, analyst ≠ confirmer, compliance ≠ dealer; super admin ფინანსურ ოპერაციაზე მხოლოდ break-glass 2 პირით.

**Upload:** magic bytes (არა extension), დაშიფრული PDF უარყოფილია, `qpdf` sanitization (JS/Launch), ClamAV + YARA, network-isolated OCR worker, ორიგინალი არასდროს inline (`Content-Disposition: attachment`), per-company prefix, re-scan 24 სთ-ში.

**PII/LLM:** LLM-ს ეგზავნება მხოლოდ დოკუმენტის ტექსტი, supplier-ის კონტაქტები redacted; არასდროს სხვა კლიენტის მონაცემი ან API key. დოკუმენტის ტექსტი განიხილება როგორც მტრული შეყვანა (prompt injection): output მხოლოდ `span_id`, tool-call აკრძალული, ინსტრუქცია იგნორირდება კოდის დონეზე.

## 10. ინტეგრაციები

| ინტეგრაცია | Phase | მიმართულება | პროტოკოლი |
|---|---|---|---|
| Email-in ინვოისები | 1 | inbound | SMTP → webhook (`invoices+{token}@in.derivative.ge`) |
| Email/SMS ალერტები | 1/2 | outbound | Resend/SES, SMS gateway |
| CSV/XLSX export | 1 | outbound | ბუღალტერია |
| ბანკის portal | 2 | both | web, IP allowlist |
| Webhooks | 2 | outbound | HTTPS + HMAC-SHA256, 5 retry, idempotency key |
| 1C / e-invoice RS.ge | 3 | outbound/inbound | HTTP service / API |
| ბანკის API | 3 | both | FIX 4.4 / MT300 / REST |
| SAP | 4 | outbound | OData/BAPI |

## 11. MVP vs later

| Phase | მოცულობა | ხანგრძლივობა | Gate |
|---|---|---|---|
| **1 Foundation** | company/entity/KYC-lite, ატვირთვა (text+scan), extraction+review, timeline, exposure, manual rate, lock (internal), request draft→submitted | 4 კვირა | 100 ინვოისი; `TOTAL_MISMATCH` 100% დაჭერილი |
| **2 Operations** | აგრეგაცია, email/Excel RFQ, quote entry+normalize, 4-eye, allocation, settlement, notifications, reconciliation | 4 კვირა | 5 ვალუტა; allocation ზუსტი; 3-way match |
| **3 Scale** | ბანკის API, 1C, e-invoice, options/swaps, SSO | 8–12 კვირა | STP quote, 2 ბანკი API-ით |
| **4 Enterprise** | SAP, consolidation, white-label, mobile | — | — |

Phase 1-ში არ შედის: option pricing, principal trading, credit line, supplier portal, AI chat, mobile.

**Acceptance criteria:** (1) 100 ინვოისი, 5 ვალუტა — p95 ≤90 წმ/ინვოისი, ≥92% ავტო-შევსება, 0 დადასტურებული `Σ lines ≠ total`; (2) due 2027-01-03 → `value_date` 2027-01-05 + flag; (3) იგივე fingerprint → 409 ბმულით; (4) lines 100+200+300 vs stated 650 → `LINE_SUM_MISMATCH`, confirm დაბლოკილი; (5) NBG +3.2% → locked უცვლელი, sensitivity გადათვლილი, audit event; (6) 10,000.00/3 = 3,333.34+3,333.33+3,333.33; (7) 60k ინვოისი ერთი user-ით → 403; (8) ორი ანალიტი → 409 `VERSION_CONFLICT`.

| # | ტესტი | Input | მოსალოდნელი |
|---|---|---|---|
| T1 | 100 ინვოისი, 5 ვალუტა | PDF/სკანი/Excel | ყველა confirmed; exposure = 5,168,700.00 |
| T2 | დუბლიკატი ორ entity-ში | იგივე ინვოისი | `DUPLICATE_EXACT`, ბლოკირება |
| T3 | არასწორი ჯამი | stated 28,100 vs computed 28,025.59 | `TOTAL_MISMATCH` |
| T4 | ვადა დღესასწაულზე | 2027-01-03 | value_date 2027-01-05 |
| T5 | კურსის shock | 2.70 → 2.85 | exposure +5.55%, locked unchanged |
| T6 | ნაწილობრივი fill | 500k მოთხოვნა, 300k ჰეჯი | P1 სრულად, P2 pro-rata, ჯამი 300k |
| T7 | confirmation mismatch | 500,000 vs 499,950 | `AMOUNT_MISMATCH`, alert |
| T8 | ინფიცირებული PDF | EICAR | rejected, არ ინახება |

## 12. რისკები და ტექნოლოგიები

| რისკი | ალბ. | გავლენა | Mitigation |
|---|---|---|---|
| OCR სიზუსტე ქართულ/რუსულ სკანებზე | მაღალი | საშუალო | 400 dpi retry, manual, supplier template |
| LLM-ის გამოგონილი ველი | საშუალო | კრიტიკული | span-only, FK fail, `TOTAL_MISMATCH`, 4-eye |
| ბანკების მხარდაჭერა | საშუალო | მაღალი | 4 ბანკი minimum, email fallback |
| ლიცენზირება (derivatives) | საშუალო | კრიტიკული | აგენტის მოდელი, იურისტის დასკვნა Phase 1-მდე |
| Partial fill → residual | მაღალი | საშუალო | 2% oversubscription, cancellation fee 0.25% |
| Invoice fraud / BEC | საშუალო | მაღალი | IBAN callback, 24სთ cooling, 4-eye |
| ღია lock პოზიცია | საშუალო | მაღალი | 300k/კლიენტი, 1.5M book, daily MtM |

| ფენა | არჩევანი | რატომ |
|---|---|---|
| OCR | Tesseract 5 (kat+eng+rus) self-hosted; Textract/Document AI fallback ცხრილებზე | ღირებულება, data residency; ცხრილებზე cloud უკეთესია |
| PDF | `pdfjs-dist` (spans+bbox), `unpdf`; `exceljs` | კოორდინატები აუცილებელია span-anchoring-ისთვის |
| LLM | structured output, temperature 0, prompt versioning | სქემა + span-only = კონტროლირებადი |
| ფული | `decimal.js` + `numeric` | ზუსტი, აუდიტირებადი |
| Queue | **pg-boss** (Phase 1–2); BullMQ >50k job/დღე | დამატებითი ინფრასტრუქტურა არ სჭირდება |
| Storage | Cloudflare R2 (Object Lock) / S3 | იაფი egress, WORM |
| DB | PostgreSQL 17 + Drizzle + RLS | ტრანზაქციული მთლიანობა |
| E-sign | Dropbox Sign / DocuSign | ISDA confirmation, audit |

**ღია კითხვები:** (1) აგენტის მოდელი საკმარისია თუ არა ლიცენზიისთვის — იურისტის დასკვნა; (2) რომელი 4 ბანკი იძლევა forward quote-ს 250k-ზე; (3) მინიმალური ticket 250k თუ 100k; (4) მონაცემთა რეზიდენტობა — EU თუ საქართველო.

**შემდეგი ნაბიჯი:** Phase 1-ის schema migration + ingestion spike 20 რეალურ ინვოისზე (5 supplier, 3 ფორმატი) — ყველაზე იაფი გზა span-anchored მიდგომის შესამოწმებლად.
