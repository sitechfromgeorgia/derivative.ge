# derivative.ge — B2B FX ჰეჯირების პლატფორმის პროდუქტის, IA და QA გეგმა

**ვერსია:** 2.0 · **თარიღი:** 2026-12-14 · **სტატუსი:** draft განსახილველად
**სფერო:** მხოლოდ გეგმა. კოდი, deploy და მონაცემთა მიგრაცია არ შესრულებულა.

## 0. პროდუქტის არსი და ხუთი გადაწყვეტილება

საჯარო საიტი (სიახლეები, სერვისები, ტრენინგები, გლოსარიუმი, კალკულატორები) რჩება ნდობისა და ლიდების არხად. პროდუქტის ბირთვი სხვაა: **B2B FX ჰეჯირების პლატფორმა იურიდიული პირებისთვის, რომლებიც ვალუტას ყიდულობენ.** კომპანია ატვირთავს ინვოისებს, პლატფორმა ამოიღებს მონაცემებს, ითვლის ვალუტის ექსპოზიციას, აფიქსირებს კურსს, აგზავნის ჰეჯის მოთხოვნას ბანკებზე, ადარებს კოტირებს და აკავშირებს შესრულებულ ჰეჯს კონკრეტულ გადახდებზე.

**ხუთი მთავარი გადაწყვეტილება:**

1. **პლატფორმა არის workflow და record system, არა საბირჟო ან სავალუტო კომპანია.** თანხას არ ვამოძრავებთ, პოზიციას არ ვიღებთ; ტრანზაქციას ასრულებს ლიცენზირებული ბანკი, ჩვენ ვაორკესტრირებთ, ვადარებთ და ვაფიქსირებთ.
2. **AI მხოლოდ დოკუმენტის ამოცნობაში.** რიცხვებს კოდი ითვლის, ადამიანი ადასტურებს. AI არასდროს ცვლის ექსპოზიციას, არ ადგენს ფასს და არ ამტკიცებს ჰეჯს.
3. **მკაცრი tenant isolation.** ყველა ოპერატიულ ცხრილს აქვს `company_id`; მოთხოვნა ყოველთვის იფილტრება მომხმარებლის კომპანიით. ჯვარედინი წვდომა ტესტდება როგორც P0.
4. **MVP 14 კვირაა:** ინვოისი → ექსპოზიცია → კურსის ფიქსაცია → ჰეჯის მოთხოვნა → ბანკების კოტირება → შესრულება → მიბმა. ბანკის API, გადახდები და e-signature MVP-ს გარეთაა.
5. **Compliance კარიბჭეა:** KYC-ის გარეშე პირველი ჰეჯი არ სრულდება; ყოველი სტატუსის ცვლილება append-only audit log-შია; ფინანსური ჩანაწერები ინახება 7 წელი.

## 1. პერსონები და jobs-to-be-done

| პერსონა | მთავარი ამოცანა (JTBD) | წარმატების კრიტერიუმი | ძირითადი ეკრანები |
|---|---|---|---|
| **კომპანიის ხაზინის მენეჯერი** (`company_user`) | იცოდეს როდის, რა ვალუტა და რამდენი უნდა გადაიხადოს; დროულად დაჰეჯოს | 20 ინვოისის ატვირთვა ≤10 წთ; ექსპოზიციის ნახვა ≤2 კლიკში; ჰეჯის მოთხოვნა ≤5 წთ | `/app`, `/app/invoices`, `/app/exposure`, `/app/hedges` |
| **კომპანიის ადმინი / CFO** (`company_admin`) | აკონტროლოს ლიმიტები, დაამტკიცოს ჰეჯი და მართოს გუნდი | დამტკიცება ≤1 სამუშაო დღეში; სრული audit trail; 0 დაუმტკიცებელი ჰეჯი ლიმიტის ზემოთ | `/app/approvals`, `/app/company/users`, `/app/company/kyc` |
| **derivative.ge ანალიტიკოსი** | გაამოწმოს ამოღებული მონაცემები, მოამზადოს და გაატაროს ჰეჯის მოთხოვნა | ექსტრაქციის 90% დადასტურება კორექციის გარეშე; quote cycle <4 სთ; 0 გამოტოვებული KYC | `/desk`, `/desk/companies/:id`, `/desk/requests/:id` |
| **ბანკის/პარტნიორის დილერი** (`bank_partner`) | მიიღოს კვალიფიცირებული მოთხოვნა და სწრაფად დააკოტიროს | კოტირება ≤2 სთ; მოთხოვნის სრულობა 100%; საკუთარი კოტირების ისტორია | `/bank`, `/bank/requests/:id` |
| **super admin / compliance** | KYC, ბანკების ონბორდინგი, audit და ინციდენტები | KYC 100% პირველ ჰეჯამდე; 0 audit ხარვეზი; ინციდენტის პასუხი ≤4 სთ | `/admin`, `/admin/kyc`, `/admin/banks`, `/admin/audit` |

საჯარო ვიზიტორი და სტუდენტი მეორადი აუდიტორიაა: ისინი მოდიან კონტენტით და კალკულატორებით, ბიზნესი კი იწყება კომპანიის რეგისტრაციიდან.

## 2. MVP scope და პრიორიტეტები

| პრიორიტეტი | მოდული | შიგთავსი | ვადა |
|---|---|---|---|
| **P0** | ბირთვი | კომპანიის რეგისტრაცია, KYC (დოკუმენტები + UBO + sanctions/PEP screening), ინვოისის ატვირთვა, AI extraction + ადამიანის დადასტურება, გადახდების timeline, ექსპოზიცია ვალუტით/თარიღით, კურსის ფიქსაცია, ჰეჯის მოთხოვნა, ბანკის პორტალი და კოტირება, შედარება, შესრულების ჩაწერა, allocation, notifications, audit, 5 როლი | კვირა 1–14 |
| **P1** | ინტეგრაციები | ბანკის API/webhook, e-signature, 1C/Xero ექსპორტი, multi-entity კომპანია, SSO, mobile PWA, კოტირების შაბლონები | Q2 2027 |
| **P2 / გარეთ** | ფართო პლატფორმა | თანხის მოძრაობა/custody, საკუთარი trading venue, AI ფასწარმოება, ავტომატური ჰეჯინგი, ღია marketplace, მობილური აპი, ბუღალტრული ავტომატიზაცია | 2027+ |

**YAGNI:** საკუთარი ბანკის ფუნქცია, custody და გადახდის ინტეგრაცია აორმაგებს ლიცენზირების, ფინანსური კონტროლისა და ინციდენტების ტვირთს. MVP ამტკიცებს ერთ რამეს: კომპანია ინვოისიდან ჰეჯამდე დროულად მიდის და ბანკები კოტირებას აძლევენ.

**Launch criteria:** 3 ბანკი ხელშეკრულებული, 10 pilot კომპანია, 100% KYC პირველ ჰეჯამდე, ექსტრაქციის სიზუსტე ≥95% (amount/currency/due date), პირველი სრული ჰეჯი end-to-end, 0 critical უსაფრთხოების ხარვეზი.

## 3. Information architecture

```
საჯარო:   /  /services/:slug  /news/:slug  /training/:slug  /glossary/:slug
          /tools/{lcr,fx-spread,payoff,forward}  /about  /contact  /legal/*  /login  /register
კომპანია: /app  /app/invoices  /app/invoices/upload  /app/invoices/:id
          /app/exposure  /app/rate-fixing  /app/hedges  /app/hedges/:id  /app/quotes/:requestId
          /app/documents  /app/company/{profile,users,kyc}  /app/settings
ანალიტიკა: /desk  /desk/inbox  /desk/companies/:id  /desk/requests/:id  /desk/kyc
ბანკი:    /bank  /bank/requests  /bank/requests/:id  /bank/quotes  /bank/profile
ადმინი:   /admin  /admin/companies  /admin/banks  /admin/users  /admin/kyc  /admin/audit  /admin/config
```

**URL პოლიტიკა:** საჯარო გვერდები ქართულად root-ზეა, ინგლისური — `/en/`-ზე. **Route map:** `/services/:slug` ↔ `/en/services/:slug`, `/news/:slug` ↔ `/en/news/:slug`, `/training/:slug` ↔ `/en/training/:slug`, `/glossary/:slug` ↔ `/en/glossary/:slug`, `/tools/*` ↔ `/en/tools/*`; აპი — ენის მიუხედავად ერთი URL. ავტორიზებული აპლიკაცია ერთ URL სივრცეს იყენებს (`/app`, `/desk`, `/bank`, `/admin`) და ენას ინახავს პროფილში — SEO არ სჭირდება, `noindex` სავალდებულოა. მრავალკომპანიიანი მომხმარებელი კომპანიას ირჩევს topbar-იდან; URL-ში კომპანიის ID არ ჩანს.

**ნავიგაცია:** კომპანიისთვის 5 პუნქტი — მიმოხილვა, ინვოისები, ექსპოზიცია, ჰეჯები, დოკუმენტები; მარჯვნივ — notifications, ენა, პროფილი. ანალიტიკოსს — inbox, კომპანიები, მოთხოვნები, KYC. ბანკს — მოთხოვნები, კოტირებები. Breadcrumbs მხოლოდ საჯარო გვერდებზე; აპში — გვერდის სათაური და back ღილაკი.

**Footer (საჯარო):** 4 სვეტი — სერვისები, რესურსები, კომპანია, ლეგალური; ქვემოთ — ენა, კონტაქტი, სოციალური, საავტორო უფლებები.

**ძებნა:** საჯარო საიტზე FTS5 (`news`, `services`, `glossary`), ≥2 სიმბოლო. აპში — ინვოისის/ჰეჯის ძებნა ნომრით, მიმწოდებლით, თარიღით; მომხმარებელი მხოლოდ საკუთარ კომპანიას ხედავს.

## 4. Content model

**საერთო:** ID — ULID (`TEXT`); თანხა — `INTEGER` tetri-ში (არასდროს float); ვალუტა — ISO 4217; დრო — ISO 8601 UTC; `status` — enum; Zod validation server boundary-ზე; უცნობი ველი → 422. ყველა tenant ცხრილს აქვს `company_id` და ინდექსი `(company_id, status)`.

| ცხრილი | ველები | Validation / ინვარიანტი |
|---|---|---|
| `companies` | `id`, `legal_name`, `tax_id`, `country`, `address`, `industry`, `base_currency`, `kyc_status`, `risk_rating` | `tax_id` 9 ციფრი, UNIQUE; `kyc_status` enum; `base_currency` ISO |
| `users` | `id`, `email`, `name`, `phone`, `password_hash`, `status`, `locale`, `last_login_at` | email UNIQUE; phone E.164; locale `ka`/`en` |
| `memberships` | `company_id`, `user_id`, `role`, `status` | UNIQUE(company_id,user_id); role enum |
| `kyc_cases` | `id`, `company_id`, `status`, `ubo_json`, `risk_rating`, `reviewer_id`, `approved_by`, `expires_at` | `approved_by ≠ reviewer_id`; status enum; ვადა 12/24/36 თვე |
| `bank_partners` | `id`, `name`, `status`, `contact_email`, `quote_ttl_min`, `api_enabled` | status enum; `quote_ttl_min` 30–240 |
| `invoices` | `id`, `company_id`, `document_id`, `number`, `supplier_name`, `currency`, `amount_minor`, `issue_date`, `due_date`, `status`, `extraction_json`, `confidence`, `confirmed_by` | amount > 0; due ≥ issue; status enum; UNIQUE(company_id, supplier_name, number) |
| `payments` | `id`, `invoice_id`, `company_id`, `due_date`, `amount_minor`, `currency`, `status`, `paid_at` | 1 ინვოისი → 1 გადახდა (MVP); amount > 0 |
| `rate_fixings` | `id`, `company_id`, `currency`, `fixing_date`, `source`, `rate`, `status`, `snapshot_hash`, `requested_by`, `confirmed_by` | rate > 0; confirm-ის შემდეგ immutable; source `nbg`/`bank` |
| `hedge_requests` | `id`, `company_id`, `currency`, `notional_minor`, `tenor_days`, `instrument`, `target_rate`, `deadline`, `status`, `created_by`, `approved_by` | notional > 0; tenor 7–365; instrument `forward`/`swap`/`option` |
| `quotes` | `id`, `request_id`, `bank_id`, `rate`, `fee_minor`, `all_in_rate`, `valid_until`, `status`, `created_by` | rate > 0; valid_until > now; ერთი აქტიური კოტირება ბანკზე |
| `hedges` | `id`, `request_id`, `quote_id`, `bank_id`, `trade_ref`, `notional_minor`, `rate`, `value_date`, `maturity_date`, `status`, `confirmed_by` | notional ≤ request; maturity > value_date |
| `hedge_allocations` | `hedge_id`, `payment_id`, `amount_minor` | SUM ≤ hedge notional; SUM ≤ payment amount; UNIQUE(hedge,payment) |
| `documents` | `id`, `company_id`, `type`, `r2_key`, `filename`, `mime`, `size`, `sha256`, `retention_until`, `uploaded_by` | mime allowlist; ≤10 MB; retention 7 წელი |
| `notifications` | `id`, `user_id`, `company_id`, `channel`, `type`, `payload_json`, `read_at`, `sent_at` | channel `email`/`in_app` |
| `approvals` | `id`, `entity_type`, `entity_id`, `requested_by`, `approver_role`, `status`, `comment`, `decided_at` | `approver ≠ requester`; status enum |
| `audit_log` | `id`, `actor_id`, `actor_role`, `company_id`, `action`, `entity`, `before_json`, `after_json`, `ip_hash`, `request_id`, `created_at` | append-only; UPDATE/DELETE trigger-ით აკრძალული |

**საჯარო კონტენტი** (მეორადი, ინახავს v1 სქემას):

| ტიპი | ველები | Validation |
|---|---|---|
| `news` | `slug`, `title_ka/en`, `summary_ka/en`, `body_ka/en`, `category_id`, `tags` (≤8), `source_url`, `published_at`, `status`, `author_id`, `cover_media_id`, `seo_title` ≤60, `seo_description` 120–155, `canonical`, `noindex` | title 8–120; summary 40–220; body 1,500–40,000; slug 3–80 |
| `services` | `slug`, `title_ka/en`, `summary`, `body`, `bullets` (3–6), `icon`, `order`, `seo_*` | summary 60–240; body 2,000–20,000 |
| `trainings` | `slug`, `title`, `level`, `syllabus` (4–8 მოდული), `duration_hours`, `price_gel`, `seats`, `format`, `language`, `sessions` (`start_at`, `city`, `capacity`, `registration_closes_at`), `seo_*` | level enum; 4–24 სთ; 0–5,000 GEL; 6–40 ადგილი |
| `glossary` | `slug`, `term_ka/en`, `definition_ka/en`, `example_ka`, `related_terms` (≤5), `seo_*` | definition 80–1,200; slug 2–80 |
| `tools` | `slug`, `description_ka/en`, `inputs_schema` (1–8 input), `formula_note`, `version` | input-ები `type`/`min`/`max`/`default`; ფორმულა კოდშია |
| `media` | `id`, `r2_key`, `filename`, `mime`, `width`/`height`, `size`, `alt_ka/en`, `credit`, `created_by` | jpeg/png/webp/avif; ≤5 MB; alt ≤160 |
| `pages` | `slug`, `title_ka/en`, `body_ka/en`, `seo_*`, `status`, `show_in_footer`, `order` | slug 3–80; body 500–20,000 |

**AI extraction:** `extraction_json` ინახავს ველების მნიშვნელობებს + confidence-ს + `model_version`-ს. Confidence ≥0.95 — წინასწარ ივსება; 0.70–0.95 — ადამიანის შემოწმება; <0.70 — ხელით შეყვანა. ამოღებული ტექსტი მონაცემია, არა ინსტრუქცია — prompt injection იგნორირდება. კოდი გადაამოწმებს ჯამს, ვალუტას, თარიღებს და დუბლიკატებს.

## 5. როლები, ნებართვები და approval workflow

| მოქმედება | company_user | company_admin | analyst | bank_partner | super_admin |
|---|---|---|---|---|---|
| საკუთარი კომპანიის მონაცემები | ✅ | ✅ | ✅ (მხილველი) | ❌ | ✅ |
| ინვოისის ატვირთვა/დადასტურება | ✅ | ✅ | ✅ (გამორჩეულის) | ❌ | ❌ |
| კომპანიის მომხმარებლების მართვა | ❌ | ✅ | ❌ | ❌ | ✅ |
| KYC-ის ატვირთვა | ✅ | ✅ | ✅ (review) | ❌ | ✅ (approve) |
| ჰეჯის მოთხოვნის შექმნა | ✅ | ✅ | ✅ | ❌ | ❌ |
| ჰეჯის დამტკიცება | ❌ | ✅ | ❌ | ❌ | ❌ |
| კოტირების გაგზავნა | ❌ | ❌ | ❌ | ✅ (მხოლოდ თავისი) | ❌ |
| კოტირების შედარება/შერჩევა | 👁 | ✅ | 👁 (რეკომენდაცია) | ❌ | ❌ |
| შესრულების დადასტურება | ❌ | ✅ | ❌ | ✅ (თავისი trade) | ❌ |
| ყველა კომპანიის ნახვა | ❌ | ❌ | ✅ | ❌ | ✅ |
| audit log | ❌ | 👁 (თავისი) | 👁 | ❌ | ✅ |
| პლატფორმის კონფიგი | ❌ | ❌ | ❌ | ❌ | ✅ |

**Workflow-ები:**

- **KYC:** კომპანია ატვირთავს რეგისტრაციის დოკუმენტს, UBO-ს და ID-ებს → analyst ამოწმებს → compliance (super_admin) ამტკიცებს. `approved_by ≠ reviewer`. უარყოფისას მიზეზი სავალდებულოა; ხელახალი გაგზავნა შესაძლებელია.
- **ინვოისი:** ატვირთვა → extraction job → company_user ადასტურებს რიცხვებს → ექსპოზიციაში ხვდება მხოლოდ დადასტურებული ინვოისი. 500,000 GEL-ზე მეტი ან confidence <0.85 — analyst-ის დამატებითი შემოწმება.
- **ჰეჯი:** company_user ქმნის draft-ს → 100,000 GEL-ზე მეტი notional-ისთვის company_admin ამტკიცებს (ორმაგი კონტროლი) → 3 ბანკზე იგზავნება → კოტირება მოქმედებს 30–240 წთ → company_admin ირჩევს → ბანკი ადასტურებს → ჰეჯი იწერება → allocation კონკრეტულ გადახდებზე.
- **კურსის ფიქსაცია:** company_user ითხოვს თარიღს/ვალუტას → analyst ადასტურებს წყაროს (NBG ან ბანკის quote) → ინახება snapshot hash-ით. ფიქსაცია benchmark-ია, არა შესრულების კურსი.

**Notifications:** 7 ტიპი — extraction დასრულდა/ვერ მოხდა, დადასტურება საჭიროა, quote მიღებულია, quote იწურება (2 სთ), ჰეჯი დამტკიცებულია/შესრულდა, გადახდა 3 დღეში, KYC სტატუსი. არხი — email + in-app; critical შეტყობინება არ ითიშება.

**Audit:** ყოველი state transition იწერება append-only ცხრილში — actor, role, company, action, before/after diff, IP hash, request ID, timestamp. ცვლილება ან წაშლა შეუძლებელია; ექსპორტი მხოლოდ super_admin-ს. შენახვა — 7 წელი.

## 6. კომპანიის კაბინეტი (MVP)

- **Dashboard:** ექსპოზიცია ვალუტით და 30/60/90 დღის ჭრილში, დაუჰეჯავი თანხა, მომდევნო გადახდები, მოლოდინში მყოფი მოქმედებები.
- **საჯარო ანგარიში:** ინახება შენახული კალკულატორები (max 50), ტრენინგების რეგისტრაციები და სტატიების ისტორია (50 ჩანაწერი / 180 დღე).
- **ინვოისები:** სია, ფილტრი სტატუსით/ვალუტით/თარიღით, ატვირთვა drag-and-drop-ით (PDF/JPEG/PNG, ≤10 MB), extraction progress, ველების დადასტურება.
- **ექსპოზიცია:** გადახდების timeline და ვალუტის ჯამები; ერთ ეკრანზე ჩანს gross, hedged, net.
- **კურსის ფიქსაცია:** ვალუტა, თარიღი, წყარო, მიმდინარე კურსი; ისტორია.
- **ჰეჯები:** მოთხოვნის შექმნა, კოტირებების შედარება (all-in rate, fee, validity), შერჩევა, შესრულებული ჰეჯები და allocation.
- **დოკუმენტები:** ინვოისები, KYC, ხელშეკრულებები, ბანკის დადასტურებები; signed URL, 7 წლიანი retention.
- **კომპანია:** პროფილი, მომხმარებლები (max 10), KYC სტატუსი, ლიმიტები.
- **პარამეტრები:** ენა, notification preferences, პაროლის შეცვლა, სესიების მართვა.

ლიმიტები MVP-ში: 500 ინვოისი/კომპანია, 10 მომხმარებელი, 5 კომპანია ერთ user-ზე (P1). მობილურზე სრული ფუნქციონალი არ საჭიროებს ცალკე აპს — responsive PWA.

## 7. ტრენინგები და საჯარო კონტენტი

საჯარო საიტი რჩება, მაგრამ მეორადია: 8 სერვისი, სიახლეები, გლოსარიუმი, 5 კალკულატორი და 3 სატრენინგო პროგრამა (Treasury Foundations, FX Risk & Hedging, ALM & Liquidity). ფასი 350–550 GEL, 24 ადგილი, კვარტალში 4 სესია (2 Tbilisi, 1 Batumi, 1 online); რეგისტრაცია იხურება 48 სთ ადრე, გაუქმება 72 სთ-მდე სრული დაბრუნებით; კორპორატიული მოთხოვნა 5–100 თანამშრომელზე, პასუხი 1 სამუშაო დღეში; გადახდა ინვოისით, ონლაინ გადახდა P2 (TBC/BOG/Stripe). ტრენინგი ლიდ-გენერაციაა პლატფორმისთვის, ამიტომ მისი განვითარება P2-ია.

## 8. SEO და საჯარო კონტენტი

საჯარო გვერდებზე `title` ≤60, `description` 120–155, ერთი H1, OG 1200×630, self-canonical, `hreflang` `ka`/`en`/`x-default` მხოლოდ სრულ თარგმანზე. Sitemap ინდექსი + ქვე-საიტმაპები; RSS ბოლო 50 სტატია. Structured data: `Organization`, `Article`, `Course`, `FAQPage`, `BreadcrumbList`. `noindex` — `/app/*`, `/desk/*`, `/bank/*`, `/admin/*`, `/search`, `/login`. 301: `http→https`, `www→apex`, `/index.html→/`; hash-ბმულები (`/#services`) client-side redirect-ით ცალკე გვერდებზე. აპლიკაციის HTML არ ინდექსირდება და არ ინახება CDN-ზე.

## 9. ანალიტიკა და მეთვალყურეობა

Plausible/Umami (cookie-less) საჯარო საიტზე; აპისთვის ცალკე product analytics (PostHog EU ან საკუთარი event table). მთავარი funnel: `company_registered → kyc_approved → invoice_uploaded → extraction_confirmed → exposure_viewed → hedge_requested → quote_received → quote_selected → hedge_executed → allocation_confirmed`.

| მეტრიკა | სამიზნე (6 თვე) |
|---|---|
| time-to-first-hedge | <72 სთ რეგისტრაციიდან |
| extraction correction rate | <5% ველებისა |
| quote cycle (request → first quote) | <4 სთ |
| hedge conversion (request → executed) | ≥25% |
| აქტიური კომპანია / თვე | 30 |
| ჰეჯირებული notional / თვე | 5 მლნ GEL |
| KYC drop-off | <20% |
| 5xx / 404 | <0.5% / <1% |

დოკუმენტის შიგთავსი, ინვოისის თანხა და კომპანიის სახელი ანალიტიკაში არ იგზავნება; მხოლოდ pseudonymous `company_id` და aggregate მეტრიკები. Alert-ები: extraction failure >5% 1 სთ-ში, quote SLA დარღვევა, KYC queue >24 სთ, 5xx >1%.

## 10. ლეგალური, KYC და compliance

- **რეგულაციური მოდელი:** პლატფორმა შუამავალია (arranger/broker), არა principal; ტრანზაქციას ასრულებს ბანკი. საჭიროა იურისტის დასკვნა, ექვემდებარება თუ არა საქმიანობა NBG-ის ლიცენზირებას და AML კანონის „ანგარიშვალდებული პირის“ სტატუსს.
- **KYC/AML:** UBO, sanctions/PEP screening, risk rating (low/medium/high), EDD მაღალი რისკისთვის, პერიოდული გადამოწმება 12/24/36 თვე, ტრანზაქციების მონიტორინგი (structuring, არაჩვეულებრივი მოცულობა), STR FIU-ში. KYC-ის გარეშე ჰეჯი დაბლოკილია.
- **დოკუმენტები:** Privacy Policy, Terms of Service, Cookie Policy, KYC/AML Policy, Bank Partner Agreement, Training Rules, Risk Disclaimer (ჰეჯი არ არის ინვესტიციური რჩევა; კოტირება ინდიკატიურია ბანკის დადასტურებამდე).
- **Retention:** KYC/ინვოისები/ჰეჯები — 7 წელი; audit — 7 წელი; application logs — 90 დღე; AI extraction payload — 12 თვე; მარკეტინგი — 24 თვე ან opt-out-მდე. წაშლის მოთხოვნა არ ვრცელდება კანონით სავალდებულო ჩანაწერებზე; ექსპორტი — 30 დღეში.
- **ხელშეკრულებები:** ბანკთან — quote/execution terms, confidentiality, liability; კომპანიასთან — platform terms, mandate to request quotes, არა custody.

## 11. QA გეგმა

### Acceptance criteria მოდულებზე

| მოდული | მისაღები კრიტერიუმი |
|---|---|
| Onboarding/KYC | კომპანიის შექმნა, 9-ციფრიანი tax ID validation, დოკუმენტების ატვირთვა, UBO, status flow; KYC-ის გარეშე ჰეჯის ღილაკი disabled |
| ინვოისები | PDF/JPEG/PNG ≤10 MB; 500 ინვოისი; duplicate number 409; ვალუტა/თანხა/თარიღი სავალდებულო |
| Extraction | job ≤60 წმ p95; confidence ველებზე; დადასტურებამდე ექსპოზიციაში არ ხვდება; correction ინახება |
| ექსპოზიცია | ჯამები ემთხვევა ინვოისებს ±0; ვალუტით/თარიღით ჭრილი; hedged + unhedged = gross |
| კურსის ფიქსაცია | snapshot hash; ორმაგი დადასტურება; დადასტურების შემდეგ ცვლილება 403 |
| ჰეჯის მოთხოვნა | ლიმიტი >100k GEL ითხოვს company_admin-ს; deadline/tenor validation; 3 ბანკზე routing |
| კოტირება | ბანკი ხედავს მხოლოდ თავის მოთხოვნებს; ვადაგასული quote ვერ აირჩევა; all-in rate სწორად ითვლება |
| შესრულება/allocation | trade_ref სავალდებულო; allocation ≤ hedge და ≤ payment; ორმაგი allocation 409 |
| Tenant isolation | company A ვერ ხედავს B-ის ინვოისს/ჰეჯს/დოკუმენტს — 404 ყველა ID-ზე |
| Notifications | 7 ტიპის event; quote expiry 2 სთ-ით ადრე; critical notification-ის გამორთვა შეუძლებელია |
| Audit/compliance | ყოველი transition ჩანს; audit-ის UPDATE/DELETE ვერ ხდება; retention job მუშაობს |
| საჯარო საიტი | 8 სერვისი, 24 სიახლე, 150 ტერმინი; sitemap/hreflang/301 ვალიდური; LCP <2.5 წმ |

### Test matrix

| დონე | წილი | ინსტრუმენტი | ფოკუსი |
|---|---|---|---|
| Unit | 60% | Vitest | თანხის არითმეტიკა tetri-ში, exposure aggregation, allocation invariants, permissions, state machines |
| Integration | 25% | Vitest + Miniflare (D1), R2 mock | upload→extraction→confirm, request→quote→execute, KYC, notifications, audit, FTS |
| E2E | 15% | Playwright (Chromium + WebKit) | 5 როლი, onboarding, invoice, hedge, quote, execution, tenant denial |

Coverage: 85% domain logic, 100% ფულის გამოთვლებსა და permission checks-ზე. Contract tests ბანკის API-სთვის (P1). AI extraction — fixture-ებით (ქართული/ინგლისური ინვოისები, scan, დახრილი ფოტო), field-level accuracy gate ≥95%.

### Performance budgets

| მეტრიკა | ბიუჯეტი |
|---|---|
| LCP (p75, მობილური) | <2.5 წმ |
| CLS / INP | <0.1 / <200 მწმ |
| Dashboard TTI | <3 წმ |
| Invoice extraction | <60 წმ p95 (async) |
| Quote comparison | <1 წმ |
| API p95 | <400 მწმ |
| JS (gzip) | <150 KB |

### Security checklist

- **Tenant isolation:** ყოველი query `company_id`-ით; IDOR ტესტები ყველა resource-ზე; 404 და არა 403 ინფორმაციის გაჟონვის თავიდან ასაცილებლად.
- **Auth:** პაროლი ≥12, PBKDF2-HMAC-SHA256 310k iteration, `__Host-session` HttpOnly/Secure/SameSite=Lax, 30 დღე; login 5/15 წთ/IP; Turnstile.
- **CSRF/XSS:** double-submit token; Markdown sanitize; CSP `default-src 'self'`; ამოღებული ტექსტი არასდროს `innerHTML`-ში.
- **SQLi/OWASP:** მხოლოდ prepared statements; დინამიური `ORDER BY` — allowlist; ყოველი input Zod-ით boundary-ზე.
- **Upload:** MIME + magic bytes, ≤10 MB, SVG აკრძალული, malware scan, R2 private, signed URL 5 წთ.
- **AI:** prompt injection-ის იზოლაცია (დოკუმენტი მონაცემია), schema-constrained output, provider DPA, no training on customer data.
- **Rate limit:** API 100/წთ/IP, auth 10/15 წთ/IP, upload 20/სთ/კომპანია.
- **Secrets/headers:** Workers Secrets; HSTS, `X-Frame-Options: DENY`, `Permissions-Policy`; lockfile + `npm audit`; `main` branch protection, 1 review, status checks.
- **Audit integrity:** INSERT-only, hash chain ან append-only export; ცვლილება trigger-ით აკრძალული.

### Accessibility და migration

WCAG 2.1 AA: სემანტიკური HTML, კლავიატურა, focus-visible, კონტრასტი ≥4.5:1, form errors `role="alert"`, ცხრილების caption. ტესტი axe + NVDA, 0 critical.

Migration: pilot 3 კომპანიით feature flag-ის უკან → shadow mode (ინვოისები მხოლოდ იკითხება) → 10 კომპანია → public launch. Rollback: Worker Deployments, D1 Time Travel 30 დღე, R2 versioning; კრიტერიუმი — 5xx >1% ან tenant leak-ის ნებისმიერი ნიშანი.

## 12. ღია კითხვები და რისკები (პრიორიტეტული)

| # | კითხვა/რისკი | გავლენა | პასუხისმგებელი | ვადა |
|---|---|---|---|---|
| 1 | **ლიცენზირება/AML სტატუსი:** საჭიროა თუ არა NBG-ის ლიცენზია ან AML კანონით ანგარიშვალდებული პირის რეგისტრაცია? | კრიტიკული — ცვლის მოდელს და launch-ს | დამფუძნებელი + იურისტი | კვირა 2 |
| 2 | **ბანკების მზაობა:** 3 ბანკი მოაწერს ხელს quote/execution terms-ს? | კრიტიკული — პლატფორმა ღირებულია მხოლოდ კონკურენტული კოტირებით | BD | კვირა 1–4 |
| 3 | **AI სიზუსტე ქართულ ინვოისებზე:** scan/დახრილი ფოტო, ქართული მიმწოდებლის სახელები | მაღალი — არასწორი ექსპოზიცია | პროდუქტი/ML | pilot-ამდე |
| 4 | **KYC პროვაიდერი:** sanctions/PEP screening-ის ღირებულება და ინტეგრაცია | მაღალი — კომპლაიანსის ბლოკერი | compliance | კვირა 3 |
| 5 | **Tenant isolation / მონაცემთა გაჟონვა:** ერთი შეცდომა = კომერციული საიდუმლოს დაკარგვა | კრიტიკული — რეპუტაცია და სამართლებრივი რისკი | ტექ. ლიდი | მუდმივი |
| 6 | **დოკუმენტების იურიდიული ძალა:** ელ. ხელმოწერა და audit-ის მისაღებობა ბანკისთვის | საშუალო — აჭიანურებს execution-ს | იურისტი | Q1 2027 |
| 7 | **ადოფცია:** კომპანიები ატვირთავენ ინვოისებს და არ დაბრუნდებიან? | მაღალი — ცარიელი პლატფორმა | პროდუქტი | pilot + 30 დღე |

**შემდეგი ნაბიჯი:** ამ გეგმის დამტკიცება, იურისტისა და 3 ბანკის დადასტურება, შემდეგ — `04-implementation-plan.md` (ეტაპები, ფაილები, ტესტები). კოდი იწყება მხოლოდ approval-ის შემდეგ.
