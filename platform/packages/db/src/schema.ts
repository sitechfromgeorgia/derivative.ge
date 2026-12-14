import {
  pgTable, pgEnum, uuid, text, timestamp, boolean, integer, numeric, date, jsonb,
  uniqueIndex, index, check, primaryKey, bigserial,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/* ─────────────────────────── enums ─────────────────────────── */

export const platformRoleEnum = pgEnum('platform_role', [
  'none', 'content_editor', 'analyst', 'dealer', 'compliance', 'super_admin', 'bank_partner',
]);
export const companyRoleEnum = pgEnum('company_role', ['company_admin', 'company_user', 'company_viewer']);
export const companyStatusEnum = pgEnum('company_status', ['onboarding', 'active', 'suspended', 'closed']);
export const kycStatusEnum = pgEnum('kyc_status', ['not_started', 'submitted', 'in_review', 'approved', 'rejected', 'expired']);
export const invoiceStatusEnum = pgEnum('invoice_status', [
  'uploaded', 'scanning', 'parsing', 'needs_review', 'confirmed', 'scheduled', 'partially_paid', 'paid', 'disputed', 'rejected', 'archived',
]);
export const obligationStatusEnum = pgEnum('obligation_status', ['open', 'partially_hedged', 'hedged', 'paid', 'cancelled']);
export const rateLockStatusEnum = pgEnum('rate_lock_status', ['quoted', 'locked', 'partially_used', 'used', 'expired', 'cancelled']);
export const rateSourceEnum = pgEnum('rate_source', ['nbg_reference', 'bank_quote', 'desk', 'json', 'soap', 'manual']);
export const hedgeRequestStatusEnum = pgEnum('hedge_request_status', [
  'draft', 'submitted', 'aggregated', 'rfq_sent', 'quotes_received', 'repricing_required', 'approved', 'executed', 'allocated', 'settled', 'closed', 'cancelled',
]);
export const instrumentEnum = pgEnum('instrument', ['forward', 'option', 'swap', 'spot']);
export const quoteBatchStatusEnum = pgEnum('quote_batch_status', ['open', 'quoting', 'selected', 'closed', 'cancelled']);
export const quoteStatusEnum = pgEnum('quote_status', ['requested', 'received', 'selected', 'expired', 'declined']);
export const hedgeStatusEnum = pgEnum('hedge_status', ['draft', 'pending_approval', 'approved', 'executed', 'confirmed', 'settled', 'cancelled']);
export const allocationStatusEnum = pgEnum('allocation_status', ['pending_client_acceptance', 'accepted', 'rejected', 'settled']);
export const settlementStatusEnum = pgEnum('settlement_status', ['scheduled', 'due', 'paid', 'failed', 'cancelled']);
export const documentKindEnum = pgEnum('document_kind', ['invoice', 'bank_confirmation', 'contract', 'bank_statement', 'payment_proof', 'other']);
export const documentStatusEnum = pgEnum('document_status', ['uploaded', 'processing', 'extracted', 'needs_review', 'confirmed', 'failed', 'rejected']);
export const extractionProviderEnum = pgEnum('extraction_provider', ['pdf_text', 'ocr', 'xlsx', 'llm', 'manual']);
export const approvalStepEnum = pgEnum('approval_step', ['company_review', 'desk_execution', 'compliance_review']);
export const approvalStatusEnum = pgEnum('approval_status', ['pending', 'approved', 'rejected', 'expired']);
export const jobStatusEnum = pgEnum('job_status', ['running', 'success', 'failed', 'skipped']);
export const contentStatusEnum = pgEnum('content_status', ['draft', 'review', 'published', 'archived']);

/* ─────────────────────────── auth (better-auth compatible) ─────────────────────────── */

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  phone: text('phone'),
  jobTitle: text('job_title'),
  locale: text('locale').notNull().default('ka'),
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
  activeCompanyId: uuid('active_company_id'),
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

/* ─────────────────────────── tenants ─────────────────────────── */

export const companies = pgTable('companies', {
  id: uuid('id').primaryKey().defaultRandom(),
  legalName: text('legal_name').notNull(),
  taxId: text('tax_id').notNull(),
  country: text('country').notNull().default('GE'),
  address: text('address'),
  industry: text('industry'),
  baseCurrency: text('base_currency').notNull().default('GEL'),
  status: companyStatusEnum('status').notNull().default('onboarding'),
  kycStatus: kycStatusEnum('kyc_status').notNull().default('not_started'),
  riskRating: text('risk_rating'),
  creditLimitGel: numeric('credit_limit_gel', { precision: 20, scale: 6 }).notNull().default('0'),
  onboardingCompletedAt: timestamp('onboarding_completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('companies_country_tax_uq').on(t.country, t.taxId),
  index('companies_status_idx').on(t.status),
]);

export const companyMembers = pgTable('company_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: companyRoleEnum('role').notNull().default('company_viewer'),
  approvalLimitGel: numeric('approval_limit_gel', { precision: 20, scale: 6 }).notNull().default('0'),
  invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').notNull().default(true),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('company_member_uq').on(t.companyId, t.userId), index('company_member_user_idx').on(t.userId)]);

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
}, (t) => [uniqueIndex('company_invite_token_uq').on(t.tokenHash), index('company_invites_email_idx').on(t.email)]);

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

/* ─────────────────────────── documents & invoices ─────────────────────────── */

export const documents = pgTable('documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  kind: documentKindEnum('kind').notNull().default('invoice'),
  storageKey: text('storage_key').notNull().unique(),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: text('sha256').notNull(),
  pageCount: integer('page_count'),
  status: documentStatusEnum('status').notNull().default('uploaded'),
  error: text('error'),
  uploadedBy: text('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
  retentionUntil: date('retention_until'),
  legalHold: boolean('legal_hold').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [
  index('documents_company_idx').on(t.companyId, t.createdAt),
  index('documents_status_idx').on(t.status),
  uniqueIndex('documents_company_sha_uq').on(t.companyId, t.sha256),
]);

export const documentSpans = pgTable('document_spans', {
  id: text('id').primaryKey(),
  documentId: uuid('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  page: integer('page').notNull(),
  charStart: integer('char_start').notNull(),
  charEnd: integer('char_end').notNull(),
  bbox: jsonb('bbox').$type<[number, number, number, number] | null>(),
  text: text('text').notNull(),
  textHash: text('text_hash').notNull(),
}, (t) => [index('document_spans_doc_idx').on(t.documentId, t.page)]);

export const extractionRuns = pgTable('extraction_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  provider: extractionProviderEnum('provider').notNull(),
  model: text('model'),
  promptVersion: text('prompt_version'),
  rawOutput: jsonb('raw_output'),
  confidence: numeric('confidence', { precision: 5, scale: 4 }),
  tokensIn: integer('tokens_in'),
  tokensOut: integer('tokens_out'),
  costUsd: numeric('cost_usd', { precision: 10, scale: 6 }),
  latencyMs: integer('latency_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('extraction_document_idx').on(t.documentId, t.createdAt)]);

export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
  supplierName: text('supplier_name').notNull(),
  supplierTaxId: text('supplier_tax_id'),
  invoiceNumber: text('invoice_number').notNull(),
  issueDate: date('issue_date').notNull(),
  dueDate: date('due_date').notNull(),
  currency: text('currency').notNull(),
  subtotal: numeric('subtotal', { precision: 20, scale: 6 }).notNull(),
  taxAmount: numeric('tax_amount', { precision: 20, scale: 6 }).notNull().default('0'),
  statedTotal: numeric('stated_total', { precision: 20, scale: 6 }).notNull(),
  computedTotal: numeric('computed_total', { precision: 20, scale: 6 }),
  status: invoiceStatusEnum('status').notNull().default('uploaded'),
  extractionMethod: extractionProviderEnum('extraction_method'),
  extractionConfidence: numeric('extraction_confidence', { precision: 5, scale: 4 }),
  fieldProvenance: jsonb('field_provenance').$type<Record<string, unknown>>(),
  fingerprint: text('fingerprint').notNull(),
  version: integer('version').notNull().default(1),
  confirmedBy: text('confirmed_by').references(() => users.id, { onDelete: 'set null' }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('invoices_fingerprint_uq').on(t.companyId, t.fingerprint),
  index('invoices_company_status_idx').on(t.companyId, t.status, t.dueDate),
  check('invoices_ccy_iso', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  check('invoices_total_nonneg', sql`${t.statedTotal} >= 0`),
  check('invoices_dates_sane', sql`${t.dueDate} >= ${t.issueDate}`),
]);

export const invoiceLines = pgTable('invoice_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  lineNo: integer('line_no').notNull(),
  description: text('description').notNull(),
  quantity: numeric('quantity', { precision: 20, scale: 6 }).notNull().default('1'),
  unitPrice: numeric('unit_price', { precision: 20, scale: 6 }).notNull(),
  lineTotal: numeric('line_total', { precision: 20, scale: 6 }).notNull(),
  taxRate: numeric('tax_rate', { precision: 7, scale: 4 }),
  taxAmount: numeric('tax_amount', { precision: 20, scale: 6 }).notNull().default('0'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),
}, (t) => [
  uniqueIndex('invoice_line_no_uq').on(t.invoiceId, t.lineNo),
  check('invoice_line_total_nonneg', sql`${t.lineTotal} >= 0`),
]);

export const paymentObligations = pgTable('payment_obligations', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  dueDate: date('due_date').notNull(),
  valueDate: date('value_date').notNull(),
  amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
  currency: text('currency').notNull(),
  status: obligationStatusEnum('status').notNull().default('open'),
  hedgedAmount: numeric('hedged_amount', { precision: 20, scale: 6 }).notNull().default('0'),
  paidAmount: numeric('paid_amount', { precision: 20, scale: 6 }).notNull().default('0'),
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
  bucketStart: date('bucket_start').notNull(),
  bucketEnd: date('bucket_end').notNull(),
  grossAmount: numeric('gross_amount', { precision: 20, scale: 6 }).notNull(),
  hedgedAmount: numeric('hedged_amount', { precision: 20, scale: 6 }).notNull().default('0'),
  netAmount: numeric('net_amount', { precision: 20, scale: 6 }).notNull(),
  gelIndicative: numeric('gel_indicative', { precision: 20, scale: 6 }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('exposure_bucket_uq').on(t.companyId, t.currency, t.bucketStart),
  check('exposure_net_matches', sql`${t.netAmount} = ${t.grossAmount} - ${t.hedgedAmount}`),
]);

/* ─────────────────────────── rate locks & hedging ─────────────────────────── */

export const rateLocks = pgTable('rate_locks', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  currency: text('currency').notNull(),
  amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
  remainingAmount: numeric('remaining_amount', { precision: 20, scale: 6 }).notNull(),
  lockedRate: numeric('locked_rate', { precision: 20, scale: 10 }).notNull(),
  referenceRate: numeric('reference_rate', { precision: 20, scale: 10 }).notNull(),
  rateDate: date('rate_date').notNull(),
  source: rateSourceEnum('source').notNull(),
  spreadBps: numeric('spread_bps', { precision: 10, scale: 2 }).notNull().default('0'),
  feeGel: numeric('fee_gel', { precision: 20, scale: 6 }).notNull().default('0'),
  status: rateLockStatusEnum('status').notNull().default('quoted'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  lockedBy: text('locked_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: text('approved_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('rate_locks_company_idx').on(t.companyId, t.status),
  check('rate_lock_amounts', sql`${t.amount} > 0 AND ${t.remainingAmount} >= 0 AND ${t.remainingAmount} <= ${t.amount}`),
  check('rate_lock_dual', sql`${t.approvedBy} IS NULL OR ${t.lockedBy} IS NULL OR ${t.approvedBy} <> ${t.lockedBy}`),
]);

export const hedgeRequests = pgTable('hedge_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  requestedBy: text('requested_by').notNull().references(() => users.id, { onDelete: 'restrict' }),
  rateLockId: uuid('rate_lock_id').references(() => rateLocks.id, { onDelete: 'set null' }),
  currency: text('currency').notNull(),
  notionalAmount: numeric('notional_amount', { precision: 20, scale: 6 }).notNull(),
  valueDate: date('value_date').notNull(),
  tenorDays: integer('tenor_days').notNull(),
  instrument: instrumentEnum('instrument').notNull().default('forward'),
  maxRate: numeric('max_rate', { precision: 20, scale: 10 }),
  status: hedgeRequestStatusEnum('status').notNull().default('draft'),
  batchId: uuid('batch_id'),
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
  check('hedge_request_dual', sql`${t.companyApprovedBy} IS NULL OR ${t.companyApprovedBy} <> ${t.requestedBy}`),
]);

export const hedgeRequestItems = pgTable('hedge_request_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  requestId: uuid('request_id').notNull().references(() => hedgeRequests.id, { onDelete: 'cascade' }),
  obligationId: uuid('obligation_id').notNull().references(() => paymentObligations.id, { onDelete: 'restrict' }),
  amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
  rateLockId: uuid('rate_lock_id').references(() => rateLocks.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('hedge_request_item_uq').on(t.requestId, t.obligationId),
  check('hedge_item_amount_positive', sql`${t.amount} > 0`),
]);

export const banks = pgTable('banks', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  contactEmail: text('contact_email'),
  status: text('status').notNull().default('active'),
  creditLimitGel: numeric('credit_limit_gel', { precision: 20, scale: 6 }),
  quoteTtlMin: integer('quote_ttl_min').notNull().default(60),
  apiEnabled: boolean('api_enabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check('bank_quote_ttl_range', sql`${t.quoteTtlMin} BETWEEN 30 AND 240`)]);

export const quoteBatches = pgTable('quote_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  currency: text('currency').notNull(),
  valueDate: date('value_date').notNull(),
  totalNotional: numeric('total_notional', { precision: 20, scale: 6 }).notNull(),
  status: quoteBatchStatusEnum('status').notNull().default('open'),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('quote_batches_open_idx').on(t.currency, t.valueDate, t.status)]);

export const bankQuotes = pgTable('bank_quotes', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').notNull().references(() => quoteBatches.id, { onDelete: 'cascade' }),
  bankId: uuid('bank_id').notNull().references(() => banks.id, { onDelete: 'restrict' }),
  quoteRef: text('quote_ref').notNull(),
  notional: numeric('notional', { precision: 20, scale: 6 }).notNull(),
  rate: numeric('rate', { precision: 20, scale: 10 }).notNull(),
  points: numeric('points', { precision: 20, scale: 10 }),
  spreadBps: numeric('spread_bps', { precision: 10, scale: 2 }),
  feeAmount: numeric('fee_amount', { precision: 20, scale: 6 }).notNull().default('0'),
  allInRate: numeric('all_in_rate', { precision: 20, scale: 10 }).notNull(),
  validUntil: timestamp('valid_until', { withTimezone: true }).notNull(),
  status: quoteStatusEnum('status').notNull().default('received'),
  documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
  enteredBy: text('entered_by').references(() => users.id, { onDelete: 'set null' }),
  notes: text('notes'),
  terms: jsonb('terms').$type<Record<string, unknown>>(),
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
  notional: numeric('notional', { precision: 20, scale: 6 }).notNull(),
  executedRate: numeric('executed_rate', { precision: 20, scale: 10 }).notNull(),
  tradeDate: date('trade_date').notNull(),
  valueDate: date('value_date').notNull(),
  status: hedgeStatusEnum('status').notNull().default('draft'),
  executedBy: text('executed_by').references(() => users.id, { onDelete: 'set null' }),
  approvedBy: text('approved_by').references(() => users.id, { onDelete: 'set null' }),
  executedAt: timestamp('executed_at', { withTimezone: true }),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  confirmationDocumentId: uuid('confirmation_document_id').references(() => documents.id, { onDelete: 'set null' }),
  terms: jsonb('terms').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('hedges_status_idx').on(t.status, t.valueDate),
  check('hedge_notional_positive', sql`${t.notional} > 0`),
  check('hedge_dual_control', sql`${t.approvedBy} IS NULL OR ${t.executedBy} IS NULL OR ${t.approvedBy} <> ${t.executedBy}`),
]);

export const hedgeAllocations = pgTable('hedge_allocations', {
  id: uuid('id').primaryKey().defaultRandom(),
  hedgeId: uuid('hedge_id').notNull().references(() => hedges.id, { onDelete: 'cascade' }),
  requestId: uuid('request_id').notNull().references(() => hedgeRequests.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
  rate: numeric('rate', { precision: 20, scale: 10 }).notNull(),
  feeAmount: numeric('fee_amount', { precision: 20, scale: 6 }).notNull().default('0'),
  status: allocationStatusEnum('status').notNull().default('pending_client_acceptance'),
  acceptedBy: text('accepted_by').references(() => users.id, { onDelete: 'set null' }),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('allocation_hedge_request_uq').on(t.hedgeId, t.requestId),
  index('allocation_company_idx').on(t.companyId, t.status),
  check('allocation_amount_positive', sql`${t.amount} > 0`),
]);

export const settlements = pgTable('settlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  allocationId: uuid('allocation_id').notNull().references(() => hedgeAllocations.id, { onDelete: 'restrict' }),
  dueDate: date('due_date').notNull(),
  amount: numeric('amount', { precision: 20, scale: 6 }).notNull(),
  currency: text('currency').notNull(),
  status: settlementStatusEnum('status').notNull().default('scheduled'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  bankRef: text('bank_ref'),
  proofDocumentId: uuid('proof_document_id').references(() => documents.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('settlement_due_idx').on(t.status, t.dueDate), uniqueIndex('settlement_bank_ref_uq').on(t.bankRef)]);

/* ─────────────────────────── ops ─────────────────────────── */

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
  uniqueIndex('approvals_one_pending_uq').on(t.entityType, t.entityId, t.step).where(sql`${t.status} = 'pending'`),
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
}, (t) => [index('audit_company_idx').on(t.companyId, t.createdAt), index('audit_entity_idx').on(t.entityType, t.entityId)]);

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
  rate: numeric('rate', { precision: 20, scale: 10 }).notNull(),
  diff: numeric('diff', { precision: 20, scale: 10 }),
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

/* ─────────────────────────── public content ─────────────────────────── */

export const media = pgTable('media', {
  id: uuid('id').primaryKey().defaultRandom(),
  storageKey: text('storage_key').notNull().unique(),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  width: integer('width'),
  height: integer('height'),
  sizeBytes: integer('size_bytes').notNull(),
  altKa: text('alt_ka'),
  altEn: text('alt_en'),
  credit: text('credit'),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const newsCategories = pgTable('news_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  nameKa: text('name_ka').notNull(),
  nameEn: text('name_en'),
  order: integer('order').notNull().default(0),
});

export const news = pgTable('news', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  titleKa: text('title_ka').notNull(),
  titleEn: text('title_en'),
  summaryKa: text('summary_ka'),
  summaryEn: text('summary_en'),
  bodyKa: text('body_ka'),
  bodyEn: text('body_en'),
  categoryId: uuid('category_id').references(() => newsCategories.id, { onDelete: 'set null' }),
  tags: text('tags').array().notNull().default([]),
  sourceUrl: text('source_url'),
  coverMediaId: uuid('cover_media_id').references(() => media.id, { onDelete: 'set null' }),
  authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
  status: contentStatusEnum('status').notNull().default('draft'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  canonical: text('canonical'),
  noindex: boolean('noindex').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('news_status_pub_idx').on(t.status, t.publishedAt), index('news_category_idx').on(t.categoryId)]);

export const services = pgTable('services', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  code: text('code'),
  titleKa: text('title_ka').notNull(),
  titleEn: text('title_en'),
  summaryKa: text('summary_ka'),
  summaryEn: text('summary_en'),
  bodyKa: text('body_ka'),
  bodyEn: text('body_en'),
  bullets: jsonb('bullets').$type<string[]>().notNull().default([]),
  order: integer('order').notNull().default(0),
  status: contentStatusEnum('status').notNull().default('draft'),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const trainings = pgTable('trainings', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  titleKa: text('title_ka').notNull(),
  titleEn: text('title_en'),
  level: text('level').notNull().default('foundation'),
  summaryKa: text('summary_ka'),
  summaryEn: text('summary_en'),
  syllabus: jsonb('syllabus').$type<string[]>().notNull().default([]),
  durationHours: integer('duration_hours').notNull().default(12),
  priceGel: numeric('price_gel', { precision: 20, scale: 6 }).notNull().default('0'),
  seats: integer('seats').notNull().default(24),
  format: text('format').notNull().default('in-person'),
  language: text('language').notNull().default('ka'),
  status: contentStatusEnum('status').notNull().default('draft'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const trainingSessions = pgTable('training_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  trainingId: uuid('training_id').notNull().references(() => trainings.id, { onDelete: 'cascade' }),
  startAt: timestamp('start_at', { withTimezone: true }).notNull(),
  endAt: timestamp('end_at', { withTimezone: true }).notNull(),
  city: text('city'),
  capacity: integer('capacity').notNull().default(24),
  registrationClosesAt: timestamp('registration_closes_at', { withTimezone: true }),
  status: text('status').notNull().default('scheduled'),
}, (t) => [index('training_sessions_start_idx').on(t.startAt)]);

export const glossary = pgTable('glossary', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  termKa: text('term_ka').notNull(),
  termEn: text('term_en'),
  definitionKa: text('definition_ka').notNull(),
  definitionEn: text('definition_en'),
  exampleKa: text('example_ka'),
  related: jsonb('related').$type<string[]>().notNull().default([]),
  status: contentStatusEnum('status').notNull().default('draft'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pages = pgTable('pages', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  titleKa: text('title_ka').notNull(),
  titleEn: text('title_en'),
  bodyKa: text('body_ka'),
  bodyEn: text('body_en'),
  status: contentStatusEnum('status').notNull().default('draft'),
  showInFooter: boolean('show_in_footer').notNull().default(false),
  order: integer('order').notNull().default(0),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
