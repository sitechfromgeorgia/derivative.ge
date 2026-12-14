# derivative.ge — B2B FX ჰეჯირების პლატფორმის არქიტექტურა და ფაზური გეგმა

**ვერსია:** 2.0 · 2026-12-14 · მხოლოდ გეგმა

## 0. სამსტრიქონიანი შეჯერება

- **რა შენდება:** იურიდიული პირებისთვის (იმპორტიორებისთვის) FX ჰეჯირების ოპერაციული სისტემა: ინვოისის ატვირთვა → მონაცემების ამოღება → გადახდების timeline და ვალუტის ექსპოზიცია → rate lock → ჰეჯის მოთხოვნა → საბანკო კოტირებები → ჰეჯის შესრულება → ალოკაცია და settlement tracking. პარალელურად რჩება საჯარო კონტენტის საიტი.
- **მიდგომა:** pnpm monorepo — Next.js 15 (App Router), ცალკე job worker და ცალკე OCR worker, PostgreSQL 17 + Drizzle ORM, VPS-ზე Docker + Dokploy, Cloudflare წინ. მრავალკომპანიიანი მოდელი RLS-ით.
- **ყველაზე სარისკო დაშვება:** სკანირებული ინვოისებიდან (ქართული/ინგლისური/რუსული) ამოღებული ველების სიზუსტე საკმარისი იქნება ადამიანის დადასტურებისთვის. თუ არა — ველების ნაწილი ხელით შეივსება, მაგრამ პროდუქტი არ ჩერდება: manual entry ყოველთვის ხელმისაწვდომია და იგივე validation-ს გადის.

---

## 1. არქიტექტურული გადაწყვეტილებები

### 1.1. Monorepo და deployable-ები

**გადაწყვეტილება: pnpm workspace monorepo, სამი deployable-ით.**

```
apps/web     → Next.js 15: საჯარო საიტი, კლიენტის app, desk, admin, API
apps/worker  → Node 22 + pg-boss: კურსები, email, quote expiry, reminders
apps/ocr     → ცალკე კონტეინერი: PDF rasterization + Tesseract, CPU-ის იზოლაცია
packages/db       → Drizzle schema, migrations, tenant-aware repositories
packages/core     → allocation/exposure ფორმულები, decimal.js, validation
packages/documents→ PDF/Excel/OCR parsers, extraction templates
packages/config   → tsconfig/eslint/prettier
```

OCR არის CPU-მძიმე და ხანგრძლივი (10-60 წამი გვერდზე); თუ web პროცესში იმუშავებს, ერთი 50-გვერდიანი სკანი მთელ აპლიკაციას შეანელებს. ცალკე კონტეინერი საშუალებას იძლევა `concurrency=2` დაყენდეს და რესურსი შეიზღუდოს. `packages/core`-ში თანხის არითმეტიკა მხოლოდ `decimal.js`-ით ხდება — JS float ფინანსურ გამოთვლებში აკრძალულია.

### 1.2. Next.js სტრუქტურა და server/client boundary

ერთი Next.js აპი, route group-ებით (URL-ს არ ცვლიან):

- `(site)/[lang]/...` — საჯარო მარკეტინგული კონტენტი, სერვისები, სიახლეები, ტრენინგები, გლოსარიუმი, კალკულატორები, კურსები.
- `(auth)/[lang]/{login,register,...}` — ავტორიზაცია.
- `(app)/app/...` — კლიენტის კაბინეტი: ინვოისები, timeline, exposures, rate locks, ჰეჯის მოთხოვნები, allocations, settlements, გუნდი.
- `(desk)/desk/...` — platform-ის ჰეჯირების დესკი: მოთხოვნების აგრეგაცია, კოტირებები, ჰეჯების შესრულება, approval.
- `/admin` — საჯარო კონტენტის CMS, users, settings, audit.

ნაგულისხმევად ყველაფერი Server Component-ია. Client island-ები: ინვოისის review ფორმა (PDF viewer + ველების რედაქტირება), timeline chart, quote comparison table, allocation preview, Tiptap რედაქტორი, ფაილის drag-and-drop. tenant მონაცემები არასდროს ქეშირდება და client-ს არასდროს გადაეცემა ზედმეტი ველებით.

### 1.3. Rendering და caching

| ნაწილი | სტრატეგია | cache |
|---|---|---|
| საჯარო გვერდები | ISR 300-3600s, `revalidateTag` publish-ზე | Next Data Cache + tag |
| `/tools/*` (კალკულატორები) | SSG | build-time |
| კურსები | ISR 300s | tag `rates` |
| `/app/*`, `/desk/*`, `/admin/*` | SSR, dynamic | `private, no-store` |
| API | dynamic | `no-store` |
| ფაილები | signed URL 5 წთ | `private, no-store` |

მთავარი წესი: **tenant მონაცემი არასდროს ხვდება shared cache-ში.** authenticated route-ებზე `fetch` cache გამორთულია; ყველა query იღებს `companyId`-ს session-იდან და გადის repository-ს, რომელიც RLS context-ს აყენებს.

### 1.4. i18n

საჯარო საიტი — `next-intl`, `[lang]`, `ka` default `/`-ზე, `en` `/en/...`-ზე. აპლიკაციის ინტერფეისი — ქართული default, ინგლისური სრულყოფილი მხარდაჭერით. ინვოისის ენა დამოუკიდებელია UI-ს ენისგან: extraction მუშაობს `kat+eng+rus` ენებზე, ხოლო თარიღის/თანხის ფორმატი განისაზღვრება დოკუმენტის ენითა და კომპანიის პროფილით.

### 1.5. SEO (საჯარო ნაწილი)

`generateMetadata`, canonical, hreflang, `sitemap.ts` DB-დან, `/rss.xml`, `next/og` ქართული ფონტით, JSON-LD (`Organization`, `NewsArticle`, `Course`, `DefinedTermSet`). ძველი ერთგვერდიანი საიტის ყველა anchor 301-ით გადადის ახალ გვერდებზე — Phase 0-ის acceptance criterion.

---

## 2. დომენური მოდელი

### 2.1. ბიზნეს flow

კომპანია ატვირთავს ინვოისს → სისტემა ამოიღებს მიმწოდებელს, ნომერს, თარიღებს, ვალუტას, თანხას და line items-ს → ადამიანი ადასტურებს → ინვოისი იშლება გადახდის ვალდებულებებად → ვალდებულებები ქმნის ვალუტის ექსპოზიციას თარიღების მიხედვით → კომპანია ფიქსირებს კურსს (rate lock) და აგზავნის ჰეჯის მოთხოვნას → დესკი აერთიანებს მოთხოვნებს, იღებს ≥3 ბანკის კოტირებას, ადარებს და ასრულებს ჰეჯს ორმაგი კონტროლით → თანხა ნაწილდება კლიენტებზე დეტერმინისტული ალგორითმით → კლიენტი ეთანხმება allocation-ს → settlement მიდის ბანკამდე.

### 2.2. Drizzle schema

ID — UUID (`gen_random_uuid()`); product/QA გეგმის ULID-ვარიანტი ექვივალენტურია და საჭიროებისამებრ მექანიკურად იცვლება. თანხა — `numeric(18,2)` (PostgreSQL exact decimal, არა float); product/QA-ს `amount_minor` (tetri) იგივე მნიშვნელობაა, კონვერტაცია მხოლოდ presentation layer-ში ხდება.

```ts
// packages/db/src/schema/auth.ts
import { pgTable, pgEnum, text, uuid, timestamp, boolean, index } from 'drizzle-orm/pg-core';

export const platformRoleEnum = pgEnum('platform_role', [
  'none', 'content_editor', 'analyst', 'compliance', 'super_admin', 'bank_partner',
]);

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  phone: text('phone'),
  jobTitle: text('job_title'),
  platformRole: platformRoleEnum('platform_role').notNull().default('none'),
  banned: boolean('banned').notNull().default(false),
  banReason: text('ban_reason'),
  banExpires: timestamp('ban_expires', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('users_platform_role_idx').on(t.platformRole)]);

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  activeCompanyId: uuid('active_company_id'),        // membership მოწმდება service-ში
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  impersonatedBy: text('impersonated_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('sessions_user_idx').on(t.userId), index('sessions_exp_idx').on(t.expiresAt)]);

export const accounts = pgTable('accounts', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('accounts_user_idx').on(t.userId)]);

export const verifications = pgTable('verifications', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('verifications_identifier_idx').on(t.identifier)]);
```

```ts
// packages/db/src/schema/tenant.ts
import {
  pgTable, pgEnum, uuid, text, timestamp, boolean, jsonb,
  uniqueIndex, index, check,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { sql } from 'drizzle-orm';

export const companyStatusEnum = pgEnum('company_status', ['onboarding', 'active', 'suspended', 'closed']);
export const companyRoleEnum = pgEnum('company_role', ['company_admin', 'company_user', 'company_viewer']);
export const kycStatusEnum = pgEnum('kyc_status', ['not_started', 'submitted', 'in_review', 'approved', 'rejected', 'expired']);

export const companies = pgTable('companies', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalName: text('legal_name').notNull(),
  taxId: text('tax_id').notNull(),
  country: text('country').notNull().default('GE'),
  baseCurrency: text('base_currency').notNull().default('GEL'),
  industry: text('industry'),
  status: companyStatusEnum('status').notNull().default('onboarding'),
  kycStatus: kycStatusEnum('kyc_status').notNull().default('not_started'),
  riskRating: text('risk_rating'),
  onboardingCompletedAt: timestamp('onboarding_completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('companies_country_tax_uq').on(t.country, t.taxId)]);

export const companyMembers = pgTable('company_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: companyRoleEnum('role').notNull().default('company_viewer'),
  invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  isActive: boolean('is_active').notNull().default(true),
}, (t) => [
  uniqueIndex('company_member_uq').on(t.companyId, t.userId),
  index('company_member_user_idx').on(t.userId),
]);

export const companyInvites = pgTable('company_invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  role: companyRoleEnum('role').notNull().default('company_user'),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('company_invite_token_uq').on(t.tokenHash),
  index('company_invites_email_idx').on(t.email),
]);

export const kycCases = pgTable('kyc_cases', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  status: kycStatusEnum('status').notNull().default('not_started'),
  uboData: jsonb('ubo_data').$type<Record<string, unknown>>(),
  riskRating: text('risk_rating'),
  reviewerId: text('reviewer_id').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: text('approved_by').references(() => users.id, { onDelete: 'set null' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('kyc_company_uq').on(t.companyId),
  check('kyc_dual_control', sql`${t.approvedBy} IS NULL OR ${t.reviewerId} IS NULL OR ${t.approvedBy} <> ${t.reviewerId}`),
]);

export const bankMembers = pgTable('bank_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  bankId: uuid('bank_id').notNull(),        // FK ბანკზე ემატება migration-ში (circular import-ის გარეშე)
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role').notNull().default('bank_user'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('bank_member_uq').on(t.bankId, t.userId)]);
```

```ts
// packages/db/src/schema/documents.ts
import {
  pgTable, pgEnum, uuid, text, timestamp, integer, bigint,
  index, uniqueIndex,
} from 'drizzle-orm/pg-core';
import { companies } from './tenant';
import { users } from './auth';

export const documentKindEnum = pgEnum('document_kind', [
  'invoice', 'bank_confirmation', 'contract', 'bank_statement', 'payment_proof', 'other',
]);
export const documentStatusEnum = pgEnum('document_status', [
  'uploaded', 'processing', 'extracted', 'needs_review', 'confirmed', 'failed', 'rejected',
]);

export const documents = pgTable('documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  kind: documentKindEnum('kind').notNull().default('invoice'),
  storageKey: text('storage_key').notNull().unique(),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  sha256: text('sha256').notNull(),
  pageCount: integer('page_count'),
  status: documentStatusEnum('status').notNull().default('uploaded'),
  extractedText: text('extracted_text'),             // DB encryption at rest (LUKS) + encrypted backups
  error: text('error'),
  uploadedBy: text('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [
  index('documents_company_idx').on(t.companyId, t.createdAt),
  index('documents_status_idx').on(t.status),
  uniqueIndex('documents_company_sha_uq').on(t.companyId, t.sha256),
]);
```

```ts
// packages/db/src/schema/invoices.ts
import {
  pgTable, pgEnum, uuid, text, timestamp, integer, numeric, date, jsonb,
  index, uniqueIndex, check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { companies } from './tenant';
import { documents } from './documents';
import { users } from './auth';

export const invoiceStatusEnum = pgEnum('invoice_status', [
  'draft', 'extracted', 'needs_review', 'confirmed', 'partially_paid', 'paid', 'cancelled',
]);
export const obligationStatusEnum = pgEnum('obligation_status', [
  'open', 'partially_hedged', 'hedged', 'paid', 'cancelled',
]);
export const extractionMethodEnum = pgEnum('extraction_method', ['pdf_text', 'ocr', 'xlsx', 'manual']);

export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
  supplierName: text('supplier_name').notNull(),
  supplierTaxId: text('supplier_tax_id'),
  invoiceNumber: text('invoice_number').notNull(),
  issueDate: date('issue_date').notNull(),
  dueDate: date('due_date').notNull(),
  currency: text('currency').notNull(),                 // ISO 4217
  subtotal: numeric('subtotal', { precision: 18, scale: 2 }).notNull(),
  taxAmount: numeric('tax_amount', { precision: 18, scale: 2 }).notNull().default('0'),
  totalAmount: numeric('total_amount', { precision: 18, scale: 2 }).notNull(),
  status: invoiceStatusEnum('status').notNull().default('draft'),
  extractionMethod: extractionMethodEnum('extraction_method'),
  extractionConfidence: numeric('extraction_confidence', { precision: 5, scale: 4 }),
  fieldProvenance: jsonb('field_provenance').$type<Record<string, unknown>>(),
  version: integer('version').notNull().default(1),
  confirmedBy: text('confirmed_by').references(() => users.id, { onDelete: 'set null' }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('invoice_supplier_number_uq').on(t.companyId, t.supplierTaxId, t.invoiceNumber)
    .where(sql`${t.status} <> 'cancelled'`),
  index('invoices_company_status_idx').on(t.companyId, t.status),
  index('invoices_due_idx').on(t.companyId, t.dueDate),
  check('invoice_total_nonneg', sql`${t.totalAmount} >= 0`),
  check('invoice_dates_sane', sql`${t.dueDate} >= ${t.issueDate}`),
]);

export const invoiceLines = pgTable('invoice_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  lineNo: integer('line_no').notNull(),
  description: text('description').notNull(),
  quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull().default('1'),
  unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }),
  taxAmount: numeric('tax_amount', { precision: 18, scale: 2 }).notNull().default('0'),
  currency: text('currency').notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),
}, (t) => [
  uniqueIndex('invoice_line_no_uq').on(t.invoiceId, t.lineNo),
  check('line_amount_nonneg', sql`${t.amount} >= 0`),
]);

export const paymentObligations = pgTable('payment_obligations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  dueDate: date('due_date').notNull(),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  currency: text('currency').notNull(),
  status: obligationStatusEnum('status').notNull().default('open'),
  hedgedAmount: numeric('hedged_amount', { precision: 18, scale: 2 }).notNull().default('0'),
  paidAmount: numeric('paid_amount', { precision: 18, scale: 2 }).notNull().default('0'),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('obligations_timeline_idx').on(t.companyId, t.currency, t.dueDate, t.status),
  check('obligation_amount_positive', sql`${t.amount} > 0`),
  check('obligation_hedged_lte', sql`${t.hedgedAmount} >= 0 AND ${t.hedgedAmount} <= ${t.amount}`),
  check('obligation_paid_lte', sql`${t.paidAmount} >= 0 AND ${t.paidAmount} <= ${t.amount}`),
]);

export const exposures = pgTable('exposures', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  currency: text('currency').notNull(),
  exposureDate: date('exposure_date').notNull(),
  grossAmount: numeric('gross_amount', { precision: 18, scale: 2 }).notNull(),
  hedgedAmount: numeric('hedged_amount', { precision: 18, scale: 2 }).notNull().default('0'),
  netAmount: numeric('net_amount', { precision: 18, scale: 2 }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('exposure_bucket_uq').on(t.companyId, t.currency, t.exposureDate),
  check('exposure_net_matches', sql`${t.netAmount} = ${t.grossAmount} - ${t.hedgedAmount}`),
]);
```

```ts
// packages/db/src/schema/hedging.ts
import {
  pgTable, pgEnum, uuid, text, timestamp, integer, numeric, date, jsonb,
  index, uniqueIndex, check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { companies } from './tenant';
import { users } from './auth';
import { documents } from './documents';
import { paymentObligations } from './invoices';

export const rateLockSourceEnum = pgEnum('rate_lock_source', ['nbg_reference', 'bank_quote', 'desk']);
export const rateLockStatusEnum = pgEnum('rate_lock_status', ['active', 'partially_consumed', 'consumed', 'expired', 'cancelled']);
export const hedgeRequestStatusEnum = pgEnum('hedge_request_status', ['draft', 'pending_company_approval', 'approved', 'rejected', 'quoted', 'allocated', 'cancelled']);
export const instrumentEnum = pgEnum('instrument', ['forward', 'option', 'swap', 'collar']);
export const quoteBatchStatusEnum = pgEnum('quote_batch_status', ['open', 'quoting', 'selected', 'closed', 'cancelled']);
export const quoteStatusEnum = pgEnum('quote_status', ['requested', 'received', 'selected', 'expired', 'declined']);
export const hedgeStatusEnum = pgEnum('hedge_status', ['draft', 'pending_approval', 'approved', 'executed', 'confirmed', 'settled', 'cancelled']);
export const allocationStatusEnum = pgEnum('allocation_status', ['pending_client_acceptance', 'accepted', 'rejected', 'settled']);
export const settlementStatusEnum = pgEnum('settlement_status', ['scheduled', 'due', 'paid', 'failed', 'cancelled']);

export const banks = pgTable('banks', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  contactEmail: text('contact_email'),
  status: text('status').notNull().default('active'),
  creditLine: numeric('credit_line', { precision: 18, scale: 2 }),
  quoteTtlMin: integer('quote_ttl_min').notNull().default(60),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check('bank_quote_ttl_range', sql`${t.quoteTtlMin} BETWEEN 30 AND 240`)]);

export const rateLocks = pgTable('rate_locks', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  currency: text('currency').notNull(),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  remainingAmount: numeric('remaining_amount', { precision: 18, scale: 2 }).notNull(),
  lockedRate: numeric('locked_rate', { precision: 18, scale: 6 }).notNull(),
  referenceRate: numeric('reference_rate', { precision: 18, scale: 6 }).notNull(),
  rateDate: date('rate_date').notNull(),
  source: rateLockSourceEnum('source').notNull(),
  status: rateLockStatusEnum('status').notNull().default('active'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  lockedBy: text('locked_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: text('approved_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('rate_locks_company_idx').on(t.companyId, t.status),
  check('rate_lock_amounts', sql`${t.amount} > 0 AND ${t.remainingAmount} >= 0 AND ${t.remainingAmount} <= ${t.amount}`),
]);

export const hedgeRequests = pgTable('hedge_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  requestedBy: text('requested_by').notNull().references(() => users.id, { onDelete: 'restrict' }),
  rateLockId: uuid('rate_lock_id').references(() => rateLocks.id, { onDelete: 'set null' }),
  currency: text('currency').notNull(),
  notionalAmount: numeric('notional_amount', { precision: 18, scale: 2 }).notNull(),
  valueDate: date('value_date').notNull(),
  tenorDays: integer('tenor_days').notNull(),
  instrument: instrumentEnum('instrument').notNull().default('forward'),
  status: hedgeRequestStatusEnum('status').notNull().default('draft'),
  notes: text('notes'),
  companyApprovedBy: text('company_approved_by').references(() => users.id, { onDelete: 'set null' }),
  companyApprovedAt: timestamp('company_approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('hedge_requests_company_idx').on(t.companyId, t.status),
  index('hedge_requests_pipeline_idx').on(t.currency, t.valueDate, t.status),
  check('hedge_request_notional_positive', sql`${t.notionalAmount} > 0`),
  check('hedge_request_tenor_positive', sql`${t.tenorDays} > 0`),
  check('hedge_request_company_dual', sql`${t.companyApprovedBy} IS NULL OR ${t.companyApprovedBy} <> ${t.requestedBy}`),
]);

export const hedgeRequestItems = pgTable('hedge_request_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  requestId: uuid('request_id').notNull().references(() => hedgeRequests.id, { onDelete: 'cascade' }),
  obligationId: uuid('obligation_id').notNull().references(() => paymentObligations.id, { onDelete: 'restrict' }),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
}, (t) => [
  uniqueIndex('hedge_request_item_uq').on(t.requestId, t.obligationId),
  check('hedge_item_amount_positive', sql`${t.amount} > 0`),
]);

export const quoteBatches = pgTable('quote_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  currency: text('currency').notNull(),
  valueDate: date('value_date').notNull(),
  totalNotional: numeric('total_notional', { precision: 18, scale: 2 }).notNull(),
  status: quoteBatchStatusEnum('status').notNull().default('open'),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('quote_batches_open_idx').on(t.currency, t.valueDate, t.status)]);

export const bankQuotes = pgTable('bank_quotes', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').notNull().references(() => quoteBatches.id, { onDelete: 'cascade' }),
  bankId: uuid('bank_id').notNull().references(() => banks.id, { onDelete: 'restrict' }),
  quoteRef: text('quote_ref').notNull(),
  notional: numeric('notional', { precision: 18, scale: 2 }).notNull(),
  rate: numeric('rate', { precision: 18, scale: 6 }).notNull(),
  points: numeric('points', { precision: 18, scale: 6 }),
  spreadBps: numeric('spread_bps', { precision: 10, scale: 2 }),
  feeAmount: numeric('fee_amount', { precision: 18, scale: 2 }).notNull().default('0'),
  effectiveCostBps: numeric('effective_cost_bps', { precision: 10, scale: 2 }).notNull(),
  validUntil: timestamp('valid_until', { withTimezone: true }).notNull(),
  status: quoteStatusEnum('status').notNull().default('received'),
  documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
  enteredBy: text('entered_by').references(() => users.id, { onDelete: 'set null' }),
  notes: text('notes'),
  terms: jsonb('terms').$type<Record<string, unknown>>(),   // option premium/strike/barrier
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('bank_quote_ref_uq').on(t.batchId, t.bankId, t.quoteRef),
  index('bank_quote_batch_idx').on(t.batchId, t.status),
  check('bank_quote_rate_positive', sql`${t.rate} > 0 AND ${t.notional} > 0`),
]);

export const hedges = pgTable('hedges', {
  id: uuid('id').primaryKey().defaultRandom(),
  hedgeRef: text('hedge_ref').notNull().unique(),
  batchId: uuid('batch_id').notNull().references(() => quoteBatches.id, { onDelete: 'restrict' }),
  bankId: uuid('bank_id').notNull().references(() => banks.id, { onDelete: 'restrict' }),
  quoteId: uuid('quote_id').references(() => bankQuotes.id, { onDelete: 'set null' }),
  instrument: instrumentEnum('instrument').notNull(),
  currency: text('currency').notNull(),
  notional: numeric('notional', { precision: 18, scale: 2 }).notNull(),
  rate: numeric('rate', { precision: 18, scale: 6 }).notNull(),
  tradeDate: date('trade_date').notNull(),
  valueDate: date('value_date').notNull(),
  status: hedgeStatusEnum('status').notNull().default('draft'),
  executedBy: text('executed_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: text('approved_by').references(() => users.id, { onDelete: 'set null' }),
  executedAt: timestamp('executed_at', { withTimezone: true }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  confirmationDocumentId: uuid('confirmation_document_id').references(() => documents.id, { onDelete: 'set null' }),
  terms: jsonb('terms').$type<Record<string, unknown>>(),   // option premium/strike/barrier
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('hedges_status_idx').on(t.status, t.valueDate),
  check('hedge_notional_positive', sql`${t.notional} > 0`),
  check('hedge_dual_control', sql`${t.approvedBy} IS NULL OR ${t.executedBy} IS NULL OR ${t.approvedBy} <> ${t.executedBy}`),
]);

export const allocations = pgTable('allocations', {
  id: uuid('id').primaryKey().defaultRandom(),
  hedgeId: uuid('hedge_id').notNull().references(() => hedges.id, { onDelete: 'cascade' }),
  hedgeRequestId: uuid('hedge_request_id').notNull().references(() => hedgeRequests.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  rate: numeric('rate', { precision: 18, scale: 6 }).notNull(),
  feeBps: numeric('fee_bps', { precision: 10, scale: 2 }).notNull().default('0'),
  feeAmount: numeric('fee_amount', { precision: 18, scale: 2 }).notNull().default('0'),
  status: allocationStatusEnum('status').notNull().default('pending_client_acceptance'),
  acceptedBy: text('accepted_by').references(() => users.id, { onDelete: 'set null' }),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('allocation_hedge_request_uq').on(t.hedgeId, t.hedgeRequestId),
  index('allocation_company_idx').on(t.companyId, t.status),
  check('allocation_amount_positive', sql`${t.amount} > 0`),
]);

export const settlements = pgTable('settlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  allocationId: uuid('allocation_id').notNull().references(() => allocations.id, { onDelete: 'restrict' }),
  dueDate: date('due_date').notNull(),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  currency: text('currency').notNull(),
  status: settlementStatusEnum('status').notNull().default('scheduled'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  bankRef: text('bank_ref'),
  proofDocumentId: uuid('proof_document_id').references(() => documents.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('settlement_due_idx').on(t.status, t.dueDate)]);
```

```ts
// packages/db/src/schema/ops.ts
import {
  pgTable, pgEnum, uuid, text, timestamp, integer, numeric, date, jsonb,
  bigserial, index, primaryKey, check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { companies } from './tenant';
import { users } from './auth';
import { documents } from './documents';

export const approvalStepEnum = pgEnum('approval_step', ['company_review', 'desk_execution', 'compliance_review']);
export const approvalStatusEnum = pgEnum('approval_status', ['pending', 'approved', 'rejected', 'expired']);
export const jobStatusEnum = pgEnum('job_status', ['running', 'success', 'failed', 'skipped']);
export const rateSourceEnum = pgEnum('rate_source', ['json', 'soap', 'manual']);

export const approvals = pgTable('approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id').notNull(),
  step: approvalStepEnum('step').notNull(),
  requiredRole: text('required_role').notNull(),
  status: approvalStatusEnum('status').notNull().default('pending'),
  requestedBy: text('requested_by').references(() => users.id, { onDelete: 'set null' }),
  actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
  comment: text('comment'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('approvals_entity_idx').on(t.entityType, t.entityId, t.status),
  uniqueIndex('approvals_one_pending_uq').on(t.entityType, t.entityId, t.step)
    .where(sql`${t.status} = 'pending'`),
]);

export const auditLog = pgTable('audit_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
  actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
  actorEmail: text('actor_email'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  before: jsonb('before'),
  after: jsonb('after'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  requestId: text('request_id'),
  prevHash: text('prev_hash'),
  hash: text('hash'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('audit_company_idx').on(t.companyId, t.createdAt),
  index('audit_entity_idx').on(t.entityType, t.entityId),
]);

export const rateSnapshots = pgTable('rate_snapshots', {
  id: uuid('id').primaryKey().defaultRandom(),
  rateDate: date('rate_date').notNull().unique(),
  source: rateSourceEnum('source').notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  checksum: text('checksum'),
  status: text('status').notNull().default('ok'),
});

export const rateValues = pgTable('rate_values', {
  snapshotId: uuid('snapshot_id').notNull().references(() => rateSnapshots.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  quantity: integer('quantity').notNull().default(1),
  rate: numeric('rate', { precision: 18, scale: 6 }).notNull(),
  diff: numeric('diff', { precision: 18, scale: 6 }),
}, (t) => [primaryKey({ columns: [t.snapshotId, t.code] }), check('rate_positive', sql`${t.rate} > 0`)]);

export const jobRuns = pgTable('job_runs', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  jobName: text('job_name').notNull(),
  status: jobStatusEnum('status').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
  attempt: integer('attempt').notNull().default(1),
  detail: text('detail'),
  error: text('error'),
}, (t) => [index('job_runs_name_idx').on(t.jobName, t.startedAt)]);

export const extractionRuns = pgTable('extraction_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),                 // tesseract | pdf_text | llm
  model: text('model'),
  promptVersion: text('prompt_version'),
  rawOutput: jsonb('raw_output'),
  confidence: numeric('confidence', { precision: 5, scale: 4 }),
  tokensIn: integer('tokens_in'),
  tokensOut: integer('tokens_out'),
  costUsd: numeric('cost_usd', { precision: 10, scale: 6 }),
  latencyMs: integer('latency_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('extraction_document_idx').on(t.documentId)]);

export const extractionTemplates = pgTable('extraction_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  supplierPattern: text('supplier_pattern').notNull(),
  fieldMap: jsonb('field_map').notNull(),
  dateFormat: text('date_format'),
  decimalSeparator: text('decimal_separator').default('.'),
  confidence: numeric('confidence', { precision: 5, scale: 4 }).default('0.5'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: text('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const apiKeys = pgTable('api_keys', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  prefix: text('prefix').notNull(),
  scopes: text('scopes').array().notNull().default([]),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
```

### 2.3. ინვარიანტები და ინდექსები

**სახელების რუკა product/QA გეგმასთან:** `rate_locks` = `rate_fixings`, `payment_obligations` = `payments`, `company_members` = `memberships`, `banks` = `bank_partners`, `bank_quotes` = `quotes`, `allocations` = `hedge_allocations`. აქ გამოყენებულია user-ის მიერ მოთხოვნილი სახელები; ცნებები იგივეა.

- `sum(invoice_lines.amount) + taxAmount == invoices.totalAmount` — მოწმდება კოდით (`decimal.js`) confirmation-ის დროს; სხვაობა > 0.01 ბლოკავს დადასტურებას.
- `sum(payment_obligations.amount) == invoice.totalAmount` — იგივე წესი.
- `payment_obligations.hedgedAmount <= amount`, `paidAmount <= amount` — DB check.
- `exposures.netAmount = grossAmount - hedgedAmount` — DB check; exposures ხელახლა ითვლება ყოველ invoice/obligation/allocation ცვლილებაზე.
- `allocations` ჯამი `<= hedges.notional`; სრული ალოკაციისას `== notional` — trigger + nightly reconciliation job.
- `hedges.approvedBy <> hedges.executedBy` — DB check + trigger; 4-eye.
- `hedge_requests.notionalAmount <= sum(open obligations)` — service validation; race-ის საწინააღმდეგოდ `SELECT ... FOR UPDATE` obligation-ებზე.
- `(companyId, supplierTaxId, invoiceNumber)` unique (გარდა cancelled) — დუბლიკატების აღკვეთა.
- ყველა tenant ცხრილზე `company_id` ინდექსის პირველი სვეტია.

**ურთიერთობები:** `companies 1—N company_members/documents/invoices/rate_locks/hedge_requests`; `invoices 1—N invoice_lines/payment_obligations`; `quote_batches 1—N bank_quotes` და `1—N hedges`; `hedges 1—N allocations`; `allocations 1—N settlements`; `hedge_requests 1—N hedge_request_items/allocations`; `users 1—N sessions/accounts/company_members`; `banks 1—N bank_members/bank_quotes/hedges`. FK-ები DB-შია, `relations()` მხოლოდ query API-სთვის.

### 2.4. D1-დან მიგრაცია

1. `wrangler d1 export derivative-ge --remote --output=d1.sql`.
2. `news` → `news` + `news_translations` (ka row სავალდებულო, en — მხოლოდ არაცარიელი ველებით); `category` → `categories`.
3. `fx_rates` → `rate_snapshots` (თარიღზე ერთი) + `rate_values`; `job_runs` → `job_runs`.
4. შემოწმება: row counts, checksum, NFC, slug dedupe; staging-ზე dry-run.
5. Cutover: 30 წუთი read-only, final delta import, DNS; D1 30 დღე read-only fallback-ად.

### 2.5. Multi-tenancy და RLS

ყველა ფინანსურ ცხრილზე ჩართულია Row-Level Security, ხოლო ცხრილის owner-იც ექვემდებარება მას (`FORCE ROW LEVEL SECURITY`):

```sql
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoices
  USING (company_id = current_setting('app.company_id', true)::uuid);
```

Repository ყოველ ტრანზაქციას იწყებს:

```ts
await db.transaction(async (tx) => {
  await tx.execute(sql`select set_config('app.company_id', ${companyId}, true)`);
  await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
  // queries...
});
```

platform-ის desk/compliance იყენებს ცალკე DB როლს შეზღუდული `BYPASSRLS`-ით და ყოველი cross-company კითხვა audit-ში იწერება. ეს ორმაგი დაცვაა: აპლიკაციის bug-იც რომ გამოტოვოს `companyId`, ბაზა მონაცემს არ დააბრუნებს. Phase 1-ის acceptance-ში სავალდებულოა ტესტი: A კომპანიის user ვერ კითხულობს B-ის invoice-ს, document-ს ან hedge-ს.

---

## 3. Document pipeline

### 3.1. ეტაპები

1. **Upload** — PDF, JPG/PNG, XLSX, CSV; მაქს. 10 MB. MIME magic-byte შემოწმება, `.xlsm`/მაკროები უარყოფილია, დაშიფრული PDF მოითხოვს პაროლს ან ხელით ატვირთვას. ფაილი ინახება private R2 bucket-ში `{companyId}/{yyyy}/{uuid}.{ext}`, SSE-AES256; DB-ში მხოლოდ key, sha256, ზომა.
2. **Antivirus** — ClamAV scan worker-ში; ინფიცირებული → `rejected`, ადმინის alert.
3. **Classification** — დოკუმენტის ტიპი (invoice, bank confirmation, statement) წესებით: ფაილის სახელი, გვერდის ტექსტი, საბანკო ლოგო. AI მხოლოდ გაურკვეველ შემთხვევაში.
4. **Text extraction** — PDF-ის text layer `pdfjs-dist`-ით; თუ გვერდზე < 100 სიმბოლოა — 300 DPI რასტერიზაცია (`pdftoppm`) და Tesseract `kat+eng+rus`. Excel — `exceljs`, მხოლოდ cached values, ფორმულები არ სრულდება.
5. **Field extraction** — template → regex წესები → საჭიროებისამებრ LLM. ყოველ ველს აქვს `{value, confidence, source, page, bbox}`.
6. **Validation & reconciliation** — Zod schema, ISO ვალუტა, თარიღების logical check, line items-ის ჯამი, tax, duplicate check.
7. **Human review** — PDF გვერდის გვერდით ფორმა; დაბალი confidence ველები highlighted; ყველა ცვლილება ინახება provenance-ში.
8. **Confirm** — მხოლოდ ადამიანი; `status=confirmed`, იქმნება payment obligations, audit entry, exposure recompute.

### 3.2. Deterministic parsing rules

- რიცხვები: ათწილადი გამყოფი კომპანიის/მიმწოდებლის template-იდან (`,` vs `.`), ათასების გამყოფები იშლება, `decimal.js`-ით parse. არასდროს `parseFloat`.
- თარიღები: მკაცრი ფორმატების სია (`dd.MM.yyyy`, `dd/MM/yyyy`, `yyyy-MM-dd`, ქართული თვეების სახელები); DB-ში `date`, ჩვენებაზე `Asia/Tbilisi`.
- ვალუტა: ISO კოდი ან სიმბოლო (`₾`, `$`, `€`, `£`) + ქვეყნის ევრისტიკა; ეჭვისას — manual.
- ინვოისის ნომერი: მიმწოდებლის template regex; უნიკალურობა კომპანიის ფარგლებში.
- line items: header row-ის დეტექცია key სიტყვებით (`description`, `qty`, `unit price`, `amount`, `დასახელება`, `რაოდენობა`, `ფასი`, `თანხა`), column mapping უჯრების კოორდინატებით.
- თარგების ბიბლიოთეკა (`extraction_templates`) იზრდება დადასტურებული ინვოისებიდან — არა LLM-იდან. ეს არის მთავარი გზა სიზუსტის გასაზრდელად დროთა განმავლობაში.

### 3.3. AI-ის საზღვარი

LLM მხოლოდ **კანდიდატი ველებისა და კლასიფიკაციის**თვისაა. ის:

- არ ითვლის ჯამს, tax-ს, კურსს, allocation-ს;
- არ ქმნის და არ ცვლის თანხას, ვალუტას ან თარიღს პირდაპირ;
- არ იღებს ინსტრუქციებს დოკუმენტის ტექსტიდან (prompt injection);
- მუშაობს მხოლოდ გამოყოფილ ტექსტზე, `temperature=0`, JSON schema output;
- პასუხი ვალიდირდება Zod-ით და ინახება `extraction_runs`-ში prompt version-ით, model-ით, cost-ით.

ყველა არითმეტიკა — `packages/core`-ის სუფთა ფუნქციები, unit test-ებით. ეს არის პასუხი კითხვაზე, რატომ არ შეიძლება LLM-ს ენდო ფულში.

### 3.4. Reconciliation

სამი დონე: (1) დოკუმენტის შიდა — line items + tax == total; (2) ინვოისი ↔ obligations — ჯამი == total; (3) ბანკის confirmation ↔ hedge — notional, rate, value date. თითოეული mismatch ქმნის `reconciliation_issues` ჩანაწერს (Phase 1-ში audit-ით, Phase 2-ში ცალკე ცხრილით). დადასტურება დაბლოკილია, სანამ ადამიანი არ გადაწყვეტს override-ს მიზეზით და შესაბამისი როლით. თუ invoice total > 500 000 GEL ან extraction confidence < 0.85 — დამატებითი `analyst` review სავალდებულოა.

---

## 4. ავტორიზაცია, როლები და წვდომა

**better-auth** — Postgres-ში native session-ებით, email/password + Google, verification/reset, rate limiting. NextAuth-ით ეს ყველაფერი ხელით აშენდება; Supabase ამატებს გარე user store-სა და RLS-ის ორმაგ მოდელს. better-auth-ის admin plugin არ გვჭირდება — ჩვენი ორდონიანი როლური მოდელი უფრო ზუსტია.

**ორი დონე:**
- `users.platform_role`: `none`, `content_editor`, `analyst`, `compliance`, `super_admin`, `bank_partner`.
- `company_members.role`: `company_admin`, `company_user`, `company_viewer`.

ეფექტური უფლება = platform role ∪ active company role. `company_viewer` მხოლოდ კითხულობს; `company_user` ქმნის ინვოისებსა და ჰეჯის draft-ს; `company_admin` ამტკიცებს და ვერ ამტკიცებს საკუთარ მოთხოვნას. `analyst` არის desk-ის ოპერატორი (მოთხოვნების დამუშავება, კოტირება, execution), `compliance`/`super_admin` — მეორე ხელი approval-ზე, `bank_partner` — მხოლოდ საკუთარი ბანკის მოთხოვნები `/bank`-ში. `content_editor` მართავს საჯარო CMS-ს.

**KYC:** კომპანია ატვირთავს რეგისტრაციის დოკუმენტს, UBO-სა და ID-ებს → `analyst` ამოწმებს → `compliance` ამტკიცებს; `approvedBy ≠ reviewerId`. KYC `approved`-მდე კომპანია ვერ ხსნის rate lock-ს ან ჰეჯის მოთხოვნას. ვადა 12/24/36 თვე, ვადის გასვლისას — ხელახალი review.

**Session:** 30 დღე კლიენტისთვის, 8 საათი desk/admin-ისთვის, `httpOnly`, `secure`, `sameSite=lax`, `__Secure-` prefix. საბანკო/ჰეჯის execution-ის წინ — re-auth (password ან TOTP). 2FA სავალდებულოა `analyst`, `compliance`, `super_admin` როლებზე Phase 2-დან.

**CSRF/rate limit:** better-auth Origin check + Server Actions-ის built-in check; login 5/60s IP+email-ზე, upload 10/საათი user-ზე, hedge request 20/დღე company-ზე, API 120/min key-ზე. Cloudflare WAF rate limiting პირველი ხაზია (Free plan-ზე 1 rule — ამიტომ ძირითადი დაცვა app-level PostgreSQL limiter-ია).

**მგრძნობიარე მონაცემები:** RLS; დისკის დონეზე LUKS; R2 SSE; `tax_id`/საბანკო ანგარიშის ნომერი — აპლიკაციური AES-256-GCM envelope encryption (key Dokploy secret-ში, rotation Phase 3); ფაილზე წვდომა მხოლოდ 5-წუთიანი signed URL-ით და ყოველი download audit-ში; production მონაცემები staging-ზე არასდროს კოპირდება დაუმასკვნელად; retention — ინვოისი/audit 7 წელი, ტექნიკური ლოგები 90 დღე.

### CMS და editorial workflow

საჯარო კონტენტისთვის — **custom admin** იმავე Next.js აპში (`/admin`), არა Payload ან Sanity. Payload მოაქვს მეორე auth/user store და Next/React ვერსიებზე მიჯაჭვულობა; Sanity — გარე მონაცემთა store, vendor cost და ქართული კონტენტის third-party-ზე გატანა. გვჭირდება მხოლოდ 5 ტიპი (news, services, training, glossary, pages) და უკვე არსებული roles/audit — custom admin 8-10 დღეა.

Workflow: `draft → review → published → archived`. `content_editor` ავსებს ka (სავალდებულო) და en (სურვილობით) tab-ებს, აგზავნის review-ზე; `super_admin` ამოწმებს preview-ს, აქვეყნებს ან აბრუნებს კომენტარით. გამოქვეყნება = `status=published`, `publishedAt=now()`, `revalidateTag`. მედია — მხოლოდ editor+; MIME/ზომის შემოწმება, `sharp` re-encode, EXIF strip; ყოველი ცვლილება `audit_log`-ში.

---

## 5. ჰეჯირების სამუშაო პროცესი

### 5.1. Rate lock

Rate lock არის კონკრეტული თარიღის/ვალუტის კურსის დაფიქსირება. `source` განასხვავებს NBG-ის საცნობარო კურსს, ბანკის კოტირებას და desk-ის ხელით შეყვანას. NBG კურსი **არ არის** სავაჭრო ფასი — ის მხოლოდ benchmark-ია; რეალური lock უნდა ეფუძნებოდეს ბანკის quotable rate-ს ან desk-ის მიერ დადასტურებულ ფასს. `approvedBy` სავალდებულოა, თუ locked rate გადახრილია reference-იდან > 50 bps-ით. Lock-ს აქვს `expiresAt` (მაგ. 15 წუთი bank quote-ისთვის, 24 საათი desk-ისთვის) და `remainingAmount` — ნაწილობრივი მოხმარება დაშვებულია.

### 5.2. მოთხოვნის აგრეგაცია და საბანკო კოტირებები

დესკი აჯგუფებს დამტკიცებულ მოთხოვნებს `currency + valueDate`-ით (`quote_batches`). მინიმუმ 3 ბანკი, მინიმუმ 2 დამოუკიდებელი კოტირება; კოტირება მოქმედებს 30-240 წუთი (`banks.quoteTtlMin`). `bank_quotes` ინახავს rate-ს, points-ს, spread-ს bps-ში, fee-ს, ვადას, დოკუმენტს. შედარება ხდება **effectiveCostBps**-ით: `(allInRate / referenceRate - 1) * 10_000 + feeBps`, სადაც all-in მოიცავს fee-ს. დესკი ირჩევს არა მხოლოდ ყველაზე დაბალ ფასს, არამედ ითვალისწინებს ბანკის credit line-ს, settlement-ის უნარსა და quote-ის ვადას; არჩევანი ინახება `selected` სტატუსით და მიზეზით audit-ში. ბანკი კოტირებას აწვდის `/bank/quotes`-იდან ან დესკი შეიყვანს ხელით.

### 5.3. 4-eye approval

ორმაგი კონტროლი ორ დონეზე:

1. **კლიენტი:** `company_user` ქმნის მოთხოვნას → `company_admin` ამტკიცებს. `requestedBy <> companyApprovedBy` (DB check + service). 100 000 GEL-ზე ნაკლები notional შეიძლება ავტომატურად დამტკიცდეს კომპანიის policy-ით, მაგრამ draft-ის ავტორი მაინც არ არის approver.
2. **დესკი:** `analyst` ამზადებს hedge-ს → `compliance` ან `super_admin` ამტკიცებს → `analyst` ასრულებს. `executedBy <> approvedBy` (DB check + trigger). execution-ის წინ re-auth.

`approvals` ცხრილი ინახავს ყოველ step-ს, actor-ს, კომენტარს, დროს. Pending approval არ იშლება — rejected რჩება ისტორიაში. ყოველი transition იწერება `audit_log`-ში `before/after`-ით და hash chain-ით (`prevHash` + `hash`), რომელსაც nightly job ამოწმებს.

### 5.4. Allocation logic

ალოკაცია დეტერმინისტულია და ხელით კორექტირება მხოლოდ audit-ით:

```
total = sum(approved request notionals)
for each request:
  raw = hedge.notional * request.notional / total
  alloc = floor(raw * 100) / 100          // 2 ათწილადი
residual = hedge.notional - sum(alloc)
alloc[largest request] += residual        // ნაშთი უდიდესზე
assert sum(alloc) == hedge.notional
```

fee `feeBps` პროპორციულად ნაწილდება; თუ ბანკის fee ფიქსირებულია, ის პროპორციულად იყოფა და ნაშთი იგივე წესით. allocation იქმნება `pending_client_acceptance` სტატუსით; კლიენტი ხედავს amount, rate, fee, settlement date-ს და ადასტურებს. მხოლოდ ამის შემდეგ იზრდება `payment_obligations.hedgedAmount` და მცირდება `exposures.netAmount`. უარის შემთხვევაში თანხა უბრუნდება pool-ს და ეძებს შემდეგ მოთხოვნას.

### 5.5. Settlement tracking

`settlements` აკავშირებს allocation-ს ვადასთან, თანხასთან, bank ref-სა და proof document-თან. სტატუსები: `scheduled → due → paid` (ან `failed`). reminder job აგზავნის შეტყობინებას 3 დღით ადრე და ვადის დღეს. ბანკის confirmation აიტვირთება `documents(kind=bank_confirmation)`-ად და მიება `hedges.confirmationDocumentId`-ზე; reconciliation ადარებს notional/rate/valueDate-ს.

---

## 6. API და MCP

- **რჩება:** `/api/health`, `/api/news`, `/api/news/:slug`, `/api/rates` — 6 თვე `Deprecation`/`Sunset` header-ებით. `/mcp/:token` იცვლება `/api/mcp`-ით (bearer key); ძველი MCP write tools (`add_news`, `update_news`) იხსნება — კონტენტი მხოლოდ CMS-იდან იწერება.
- **საჯარო API:** `/api/v1/news`, `/api/v1/rates/latest`, `/api/v1/rates?from&to&codes`, `/api/v1/glossary`, `/api/v1/trainings` — GET, cacheable, ETag.
- **კლიენტის API (Phase 3):** `POST /api/v1/invoices` (multipart + `Idempotency-Key`), `GET /api/v1/invoices/:id`, `GET /api/v1/exposures`, `POST /api/v1/hedge-requests`, `GET /api/v1/allocations`. OAuth2 client credentials ან API key `dg_live_...` (მხოლოდ hash + prefix DB-ში), scope `invoices:write`, `hedges:write`.
- **Webhooks (Phase 3):** `hedge.executed`, `allocation.created`, `settlement.paid` — HMAC-SHA256 signature, retry 5-ჯერ.
- **MCP:** `/api/mcp`, Streamable HTTP, bearer key. Tools მხოლოდ საჯარო კონტენტზე და კურსებზე: `list_news`, `get_news`, `get_rates`, `get_rate_history`, `search_glossary`. ფინანსურ ობიექტებზე MCP **read-only** და მხოლოდ `desk:read` scope-ით, თუ ჩართულია; write tools ფინანსურ მონაცემებზე არ არსებობს. ეს განზრახია: LLM-ს არ აქვს უფლება შეცვალოს თანხა, კურსი ან ჰეჯი.
- **CORS:** public read `*` მხოლოდ GET-ზე; authenticated API — CORS გამორთული; MCP ბრაუზერიდან არ მუშაობს.
- **Rate limits:** key 120/min, ანონიმური IP 60/min, upload 10/საათი, login 5/60s.

---

## 7. ფონური jobs

**pg-boss** PostgreSQL-ზე (Redis არ გვჭირდება): transactional enqueue, retry/backoff, cron timezone-ით, dead-letter. Queues:

| queue | დანიშნულება | retry |
|---|---|---|
| `document.extract` | PDF/Excel parsing | 3, backoff 30s |
| `document.ocr` | Tesseract, CPU-heavy | 2, timeout 10 წთ |
| `rates.refresh` | NBG JSON → SOAP fallback | 4, 60s→15min |
| `exposure.recompute` | safety-net recompute | 3 |
| `allocation.reconcile` | ჯამების შემოწმება | 3 |
| `quote.expire` | ვადაგასული კოტირებები | 2 |
| `settlement.remind` | 3 დღით ადრე/ვადის დღეს | 3 |
| `email.send` | ტრანზაქციული email | 5 |
| `audit.verify` | hash chain-ის შემოწმება | 2 |
| `cleanup` | sessions, tokens, orphan files | 2 |

**NBG:** JSON (10s timeout) → SOAP `services.nbg.gov.ge` (15s) → ბოლო ცნობილი snapshot. ვალიდაცია: 6 კოდი, rate > 0, თარიღი არ არის მომავალში/7 დღეზე ძველი, გადახრა ≤ 15%. ორივე provider-ის წარუმატებლობისას — alert, manual override admin-ში, `/api/v1/rates/latest` აბრუნებს `stale: true`-ს. **Self-heal:** თუ ბოლო snapshot business-day-ზე 12 საათზე ძველია, read აგზავნის `rates.refresh`-ს (`singletonKey`) და მაინც აბრუნებს ბოლო კურსს. 26 საათი წარმატებული run-ის გარეშე — Telegram/email alert.

**OCR:** `apps/ocr` მოიხმარს `document.ocr`-ს concurrency 2-ით; 50-გვერდიანი სკანი იყოფა გვერდებად და ნაწილდება ცალკეულ jobs-ად, რომ ერთი დოკუმენტი მთელ worker-ს არ დაკავოს. timeout 10 წუთი, poison job → `needs_review` და ადამიანისთვის შეტყობინება.

**Email:** Resend, `mail.derivative.ge`, SPF/DKIM/DMARC; ყველა გაგზავნა queue-დან, არა request-იდან.

---

## 8. Deployment, backup და observability

**VPS:** 8 vCPU, 16 GB RAM, 160 GB NVMe (OCR-ისთვის 4 vCPU/8 GB საკმარისი არ არის კომფორტულად), Ubuntu 24.04, Docker 27, Dokploy. კონტეინერები: `web` (2 replica, 1.5 GB), `worker` (512 MB), `ocr` (3 GB, 2 vCPU limit), `postgres` 17 (4 GB), `caddy` მხოლოდ standalone-ში (Dokploy-ში Traefik).

**Dockerfile:** multi-stage, `output: 'standalone'`, non-root, `sharp`, `HEALTHCHECK /api/health`. `docker-compose` აერთიანებს web/worker/ocr/postgres; Postgres tuning: `shared_buffers=3GB`, `effective_cache_size=8GB`, `work_mem=32MB`, `maintenance_work_mem=1GB`, `max_connections=120`, `pg_stat_statements`.

```yaml
services:
  web:
    build: { context: ., dockerfile: apps/web/Dockerfile }
    env_file: .env
    depends_on: { postgres: { condition: service_healthy } }
    healthcheck: { test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/api/health"], interval: 15s, retries: 5 }
    deploy: { replicas: 2 }
  worker:
    build: { context: ., dockerfile: apps/worker/Dockerfile }
    env_file: .env
    depends_on: { postgres: { condition: service_healthy } }
  ocr:
    build: { context: ., dockerfile: apps/ocr/Dockerfile }
    env_file: .env
    cpus: "2.0"
    mem_limit: 3g
  postgres:
    image: postgres:17-alpine
    environment: { POSTGRES_DB: derivative, POSTGRES_USER: derivative, POSTGRES_PASSWORD: ${DB_PASSWORD} }
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U derivative"], interval: 10s }
  caddy:
    image: caddy:2-alpine
    profiles: ["standalone"]
    ports: ["80:80", "443:443"]
    volumes: [./Caddyfile:/etc/caddy/Caddyfile, caddy:/data]
volumes: { pgdata: {}, caddy: {} }
```

**Migrations:** `drizzle-kit generate` → SQL review → `drizzle-kit migrate` one-shot. წესი expand → deploy → contract; destructive ცვლილება ცალკე release-ში. deploy-მდე ავტომატური `pg_dump`.

**Zero-downtime:** 2 web replica, `start-first` (Dokploy rolling; Compose-ის `update_config` მხოლოდ Swarm-ში მუშაობს), healthcheck `/api/health`; migration backward-compatible. Rollback: image tag `sha-`, ბოლო 10 ინახება; DB rollback მხოლოდ expand/contract-ით.

**Backups:** ყოველდღე 03:00 Tbilisi `pg_dump -Fc` → `age` დაშიფვრა → R2 offsite; 30 daily / 12 weekly / 12 monthly. დოკუმენტები R2-ში უკვე offsite-ია; media ცალკე `rclone sync`. **Restore drill თვეში ერთხელ** staging-ზე. RPO 24 საათი (სურვილისამებრ 5 წუთი WAL-G-ით), RTO 60 წუთი.

**Observability:** pino JSON → stdout, Docker rotation; Sentry (web/worker/ocr, release + trace 10%); Sentry Cron Monitor `rates.refresh`; Better Stack 1-წუთიანი check 2 რეგიონიდან; alert Telegram/email. `/api/health` (liveness) და `/api/health/deep` (DB, migration, queue lag, rates age, OCR backlog; internal token).

**Staging:** `staging.derivative.ge`, ცალკე DB, ანონიმიზებული ინვოისები, basic-auth + `noindex`. production მონაცემები არასდროს კოპირდება.

---

## 9. Route map და folder structure

| Route | დანიშნულება | წვდომა |
|---|---|---|
| `/[lang]`, `/services/[slug]`, `/news/[slug]`, `/articles/[slug]`, `/glossary`, `/glossary/[slug]`, `/rates`, `/tools` | საჯარო საიტი | public |
| `/[lang]/training`, `/[lang]/training/[slug]`, `/[lang]/contact` | ტრენინგები/კონტაქტი | public |
| `/[lang]/{login,register,verify-email,forgot-password}` | auth | guest |
| `/app` | კომპანიის dashboard | member |
| `/app/invoices`, `/app/invoices/upload`, `/app/invoices/[id]` | ინვოისები/review | company_user+ |
| `/app/exposure`, `/app/documents` | გადახდების timeline, ექსპოზიცია | member |
| `/app/rate-fixing`, `/app/hedges`, `/app/hedges/[id]`, `/app/quotes/[requestId]` | lock/მოთხოვნა/კოტირება | company_user+ |
| `/app/company/{profile,users,kyc}`, `/app/settings` | კომპანია/გუნდი/KYC | company_admin |
| `/desk`, `/desk/inbox`, `/desk/companies/[id]`, `/desk/requests/[id]`, `/desk/kyc` | ჰეჯირების დესკი | analyst/compliance |
| `/bank`, `/bank/requests`, `/bank/requests/[id]`, `/bank/quotes`, `/bank/profile` | ბანკის პორტალი | bank_partner |
| `/admin`, `/admin/news`, `/admin/media`, `/admin/companies`, `/admin/banks`, `/admin/users`, `/admin/kyc`, `/admin/audit`, `/admin/config` | CMS/ადმინი | super_admin/content_editor |
| `/api/auth/[...all]`, `/api/v1/*`, `/api/mcp`, `/api/health` | API | mixed |
| `/rss.xml`, `/sitemap.xml`, `/robots.txt` | SEO | public |

```
derivative.ge/
├── apps/
│   ├── web/
│   │   ├── app/
│   │   │   ├── (site)/[lang]/{page,news,services,training,glossary,rates,tools}
│   │   │   ├── (auth)/[lang]/{login,register,verify-email,forgot-password}
│   │   │   ├── (app)/app/{invoices,exposure,rate-fixing,hedges,quotes,documents,company,settings}
│   │   │   ├── (desk)/desk/{inbox,companies,requests,kyc}
│   │   │   ├── (bank)/bank/{requests,quotes,profile}
│   │   │   ├── admin/{news,media,companies,banks,users,kyc,audit,config}
│   │   │   ├── api/{auth/[...all],v1,mcp,health}
│   │   │   ├── rss.xml/route.ts
│   │   │   ├── sitemap.ts
│   │   │   └── robots.ts
│   │   ├── components/{site,app,desk,bank,admin,documents,ui}
│   │   ├── lib/{auth,session,tenant,seo,rate-limit}
│   │   ├── messages/{ka.json,en.json}
│   │   ├── middleware.ts
│   │   └── Dockerfile
│   ├── worker/src/{index,queues,jobs/{rates,email,quotes,settlements,audit}}
│   └── ocr/src/{index,pdf,tesseract,classify}
├── packages/
│   ├── db/src/schema/{auth,tenant,documents,invoices,hedging,ops}.ts
│   ├── core/src/{money,exposure,allocation,pricing,validation}
│   ├── documents/src/{pdf,excel,ocr,templates,reconcile}
│   └── config/
├── docker-compose.yml
├── .github/workflows/ci.yml
└── package.json
```

---

## 10. ფაზური გეგმა

| Phase | რა შედის | Effort | Acceptance criteria |
|---|---|---|---|
| **0. Public site foundation** | monorepo, Next 15, design tokens, საჯარო გვერდები, CMS (news/services/training/glossary), NBG pipeline, SEO/sitemap/RSS/OG, Docker/staging, backups | **8 დღე** | საჯარო საიტი ka/en მუშაობს; editor აქვეყნებს და 60 წამში ჩანს; ყველა ძველი anchor 301; Lighthouse ≥ 90; staging + restore drill; NBG SOAP probe წარმატებული |
| **1. Auth + invoice upload/extraction + timeline** | better-auth, companies/members/invites, KYC upload/review, RLS, document upload (R2, ClamAV), PDF/Excel/OCR pipeline, deterministic templates, review UI, invoices/obligations, exposures, audit | **18 დღე** | კომპანია იწვევს 3 user-ს როლებით; KYC approved-მდე rate lock/hedge მიუწვდომელია; 30 ტესტ-ინვოისი (text PDF, scan, XLSX) მუშავდება; field accuracy ≥ 90% ადამიანის review-მდე; ყველა დადასტურებული ინვოისის ჯამი ზუსტია 0.01-მდე; A კომპანია ვერ ხედავს B-ის მონაცემებს; timeline/exposure სწორია; audit სრული |
| **2. Rate lock + hedge request + bank quotes + allocation** | rate locks, approval engine, 4-eye, quote batches, bank portal (`/bank/quotes`), hedge execution, allocations, client acceptance, settlements, notifications | **18 დღე** | სრული flow: 3 მოთხოვნა → 2 approval → 3 კოტირება → hedge → allocate 3 კლიენტზე; ჯამი == notional ზუსტად; `executedBy != approvedBy` ტესტი; quote TTL 30-240 წუთი პატივს სცემს; client acceptance ცვლის exposure-ს; settlement reminder მუშაობს; audit hash chain სწორია |
| **3. Payments/reporting/integrations** | საკომისიოს გადახდა, statements (PDF/CSV), bank confirmation ingestion, accounting export, partner API/webhooks, load tests, hardening | **12 დღე** | გადახდა idempotent; თვიური statement სწორია; bank confirmation reconciliation; API 50 concurrent request-ზე სტაბილური; webhook signature; restore drill < 60 წთ; OWASP/tenant isolation checklist დახურული |

**სულ: 56 დღე + 20% buffer ≈ 67 დღე.** ერთი full-stack დეველოპერით ~13-14 კვირა; ორით (backend/document + frontend/desk) ~8-9 კვირა. OCR-ის ხარისხზე ცალკე 3-5 დღიანი spike Phase 1-ის დასაწყისში, რეალური ინვოისების corpus-ით.

---

## 11. რისკები და mitigation

| რისკი | ალბ. | გავლენა | Mitigation |
|---|---|---|---|
| სკანირებული ინვოისების დაბალი სიზუსტე (ქართული/რუსული, ცუდი ხარისხი) | მაღალი | მაღალი | human confirmation, template library, confidence threshold, manual entry, corpus-ით ტესტვა |
| LLM შეცდომით ცვლის თანხას/თარიღს | საშუალო | კრიტიკული | LLM მხოლოდ candidate; ყველა ჯამი კოდით; Zod + reconciliation; provenance; LLM-ს არ აქვს write tool |
| multi-tenant მონაცემის გაჟონვა | დაბალი | კრიტიკული | RLS + repository guard + cross-tenant e2e ტესტები + pen-test Phase 2-ის ბოლოს |
| არასწორი allocation/rounding დავა | საშუალო | მაღალი | დეტერმინისტული ალგორითმი, DB check, client acceptance, audit, nightly reconcile |
| 4-eye-ისთვის ხელის ავლა (ერთი ადამიანი ორივე როლში) | საშუალო | კრიტიკული | DB trigger `executedBy != approvedBy`, role separation, re-auth, audit alert |
| ბანკის quote-ის ვადის გასვლა/არასწორი ფასი | საშუალო | მაღალი | `validUntil` validation, execution-მდე ხელახალი დადასტურება, quote document, audit |
| NBG API-ის ბლოკირება | მაღალი | საშუალო | SOAP fallback, last-known-good, manual override, 26h alert |
| საგადახდო/სამართლებრივი მოდელი გაურკვეველია (principal vs agent) | მაღალი | მაღალი | იურიდიული review Phase 0-ში; კონტრაქტის/ლიცენზიის გადაწყვეტა Phase 2-მდე |
| ერთი VPS წყდება | დაბალი | მაღალი | offsite backup, restore drill, runbook, RTO 60 წთ |
| ფინანსური დოკუმენტის მოპარვა | დაბალი | კრიტიკული | private R2, SSE, signed URL 5 წთ, LUKS, audit, least privilege, 2FA desk-ზე |

---

## 12. რა კეთდება პირველ რიგში

1. **Tenant + RLS + audit ფუნდამენტი** — ყველა ფინანსური ცხრილი ამაზე დგას; მისი შეცვლა გვიან ძალიან ძვირია.
2. **Document pipeline + human confirmation** — პროდუქტის ბირთვი და კონკურენტული უპირატესობა; Phase 1-ის ყველაზე გრძელი რისკი.
3. **Exposure-ის მათემატიკა** (`decimal.js`, obligations → buckets) — თუ ეს არასწორია, ყველა hedge/allocation არასწორია.
4. **Approval + 4-eye ძრავი** — უნდა არსებობდეს ჰეჯის პირველ write-ამდე, არა მის შემდეგ.
5. **NBG rates + საჯარო საიტი** — Phase 0-ში პარალელურად; ეს არის არსებული production ხარვეზი და მარკეტინგული ფასადი.

**გადასაწყვეტი დაწყებამდე:** (ა) derivative.ge არის principal თუ agent/broker ბანკთან ურთიერთობაში — ეს განსაზღვრავს კონტრაქტებს, ლიცენზიას, settlement-სა და აღრიცხვას; (ბ) ვინ ასრულებს ჰეჯს და რა ლიცენზიით; (გ) ბანკების სია და credit lines; (დ) OCR self-hosted თუ cloud (მონაცემთა რეზიდენტობა); (ე) დამტკიცების ზღვრები და როლები კომპანიებში; (ვ) ინვოისების/audit-ის retention პოლიტიკა.
