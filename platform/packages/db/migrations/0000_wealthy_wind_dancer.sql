CREATE TYPE "public"."allocation_status" AS ENUM('pending_client_acceptance', 'accepted', 'rejected', 'settled');--> statement-breakpoint
CREATE TYPE "public"."approval_status" AS ENUM('pending', 'approved', 'rejected', 'expired');--> statement-breakpoint
CREATE TYPE "public"."approval_step" AS ENUM('company_review', 'desk_execution', 'compliance_review');--> statement-breakpoint
CREATE TYPE "public"."company_role" AS ENUM('company_admin', 'company_user', 'company_viewer');--> statement-breakpoint
CREATE TYPE "public"."company_status" AS ENUM('onboarding', 'active', 'suspended', 'closed');--> statement-breakpoint
CREATE TYPE "public"."content_status" AS ENUM('draft', 'review', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."document_kind" AS ENUM('invoice', 'bank_confirmation', 'contract', 'bank_statement', 'payment_proof', 'other');--> statement-breakpoint
CREATE TYPE "public"."document_status" AS ENUM('uploaded', 'processing', 'extracted', 'needs_review', 'confirmed', 'failed', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."extraction_provider" AS ENUM('pdf_text', 'ocr', 'xlsx', 'llm', 'manual');--> statement-breakpoint
CREATE TYPE "public"."hedge_request_status" AS ENUM('draft', 'submitted', 'aggregated', 'rfq_sent', 'quotes_received', 'repricing_required', 'approved', 'executed', 'allocated', 'settled', 'closed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."hedge_status" AS ENUM('draft', 'pending_approval', 'approved', 'executed', 'confirmed', 'settled', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."instrument" AS ENUM('forward', 'option', 'swap', 'spot');--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('uploaded', 'scanning', 'parsing', 'needs_review', 'confirmed', 'scheduled', 'partially_paid', 'paid', 'disputed', 'rejected', 'archived');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('running', 'success', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."kyc_status" AS ENUM('not_started', 'submitted', 'in_review', 'approved', 'rejected', 'expired');--> statement-breakpoint
CREATE TYPE "public"."obligation_status" AS ENUM('open', 'partially_hedged', 'hedged', 'paid', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."platform_role" AS ENUM('none', 'content_editor', 'analyst', 'dealer', 'compliance', 'super_admin', 'bank_partner');--> statement-breakpoint
CREATE TYPE "public"."quote_batch_status" AS ENUM('open', 'quoting', 'selected', 'closed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."quote_status" AS ENUM('requested', 'received', 'selected', 'expired', 'declined');--> statement-breakpoint
CREATE TYPE "public"."rate_lock_status" AS ENUM('quoted', 'locked', 'partially_used', 'used', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."rate_source" AS ENUM('nbg_reference', 'bank_quote', 'desk', 'json', 'soap', 'manual');--> statement-breakpoint
CREATE TYPE "public"."settlement_status" AS ENUM('scheduled', 'due', 'paid', 'failed', 'cancelled');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"step" "approval_step" NOT NULL,
	"required_role" text NOT NULL,
	"status" "approval_status" DEFAULT 'pending' NOT NULL,
	"requested_by" text,
	"actor_id" text,
	"comment" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"company_id" uuid,
	"actor_id" text,
	"actor_email" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"before" jsonb,
	"after" jsonb,
	"ip" text,
	"user_agent" text,
	"request_id" text,
	"prev_hash" text,
	"hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"bank_id" uuid NOT NULL,
	"quote_ref" text NOT NULL,
	"notional" numeric(20, 6) NOT NULL,
	"rate" numeric(20, 10) NOT NULL,
	"points" numeric(20, 10),
	"spread_bps" numeric(10, 2),
	"fee_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"all_in_rate" numeric(20, 10) NOT NULL,
	"valid_until" timestamp with time zone NOT NULL,
	"status" "quote_status" DEFAULT 'received' NOT NULL,
	"document_id" uuid,
	"entered_by" text,
	"notes" text,
	"terms" jsonb,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_quote_rate_positive" CHECK ("bank_quotes"."rate" > 0 AND "bank_quotes"."notional" > 0)
);
--> statement-breakpoint
CREATE TABLE "banks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"contact_email" text,
	"status" text DEFAULT 'active' NOT NULL,
	"credit_limit_gel" numeric(20, 6),
	"quote_ttl_min" integer DEFAULT 60 NOT NULL,
	"api_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "banks_code_unique" UNIQUE("code"),
	CONSTRAINT "bank_quote_ttl_range" CHECK ("banks"."quote_ttl_min" BETWEEN 30 AND 240)
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_name" text NOT NULL,
	"tax_id" text NOT NULL,
	"country" text DEFAULT 'GE' NOT NULL,
	"address" text,
	"industry" text,
	"base_currency" text DEFAULT 'GEL' NOT NULL,
	"status" "company_status" DEFAULT 'onboarding' NOT NULL,
	"kyc_status" "kyc_status" DEFAULT 'not_started' NOT NULL,
	"risk_rating" text,
	"credit_limit_gel" numeric(20, 6) DEFAULT '0' NOT NULL,
	"onboarding_completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "company_role" DEFAULT 'company_user' NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"invited_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" "company_role" DEFAULT 'company_viewer' NOT NULL,
	"approval_limit_gel" numeric(20, 6) DEFAULT '0' NOT NULL,
	"invited_by" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_spans" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" uuid NOT NULL,
	"page" integer NOT NULL,
	"char_start" integer NOT NULL,
	"char_end" integer NOT NULL,
	"bbox" jsonb,
	"text" text NOT NULL,
	"text_hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"kind" "document_kind" DEFAULT 'invoice' NOT NULL,
	"storage_key" text NOT NULL,
	"filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"page_count" integer,
	"status" "document_status" DEFAULT 'uploaded' NOT NULL,
	"error" text,
	"uploaded_by" text,
	"retention_until" date,
	"legal_hold" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "documents_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "exposures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"bucket_start" date NOT NULL,
	"bucket_end" date NOT NULL,
	"gross_amount" numeric(20, 6) NOT NULL,
	"hedged_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"net_amount" numeric(20, 6) NOT NULL,
	"gel_indicative" numeric(20, 6),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exposure_net_matches" CHECK ("exposures"."net_amount" = "exposures"."gross_amount" - "exposures"."hedged_amount")
);
--> statement-breakpoint
CREATE TABLE "extraction_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"provider" "extraction_provider" NOT NULL,
	"model" text,
	"prompt_version" text,
	"raw_output" jsonb,
	"confidence" numeric(5, 4),
	"tokens_in" integer,
	"tokens_out" integer,
	"cost_usd" numeric(10, 6),
	"latency_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "glossary" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"term_ka" text NOT NULL,
	"term_en" text,
	"definition_ka" text NOT NULL,
	"definition_en" text,
	"example_ka" text,
	"related" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "glossary_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "hedge_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hedge_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"rate" numeric(20, 10) NOT NULL,
	"fee_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"status" "allocation_status" DEFAULT 'pending_client_acceptance' NOT NULL,
	"accepted_by" text,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocation_amount_positive" CHECK ("hedge_allocations"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "hedge_request_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"obligation_id" uuid NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"rate_lock_id" uuid,
	CONSTRAINT "hedge_item_amount_positive" CHECK ("hedge_request_items"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "hedge_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"requested_by" text NOT NULL,
	"rate_lock_id" uuid,
	"currency" text NOT NULL,
	"notional_amount" numeric(20, 6) NOT NULL,
	"value_date" date NOT NULL,
	"tenor_days" integer NOT NULL,
	"instrument" "instrument" DEFAULT 'forward' NOT NULL,
	"max_rate" numeric(20, 10),
	"status" "hedge_request_status" DEFAULT 'draft' NOT NULL,
	"batch_id" uuid,
	"notes" text,
	"company_approved_by" text,
	"company_approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hedge_request_notional_positive" CHECK ("hedge_requests"."notional_amount" > 0),
	CONSTRAINT "hedge_request_tenor_positive" CHECK ("hedge_requests"."tenor_days" > 0),
	CONSTRAINT "hedge_request_dual" CHECK ("hedge_requests"."company_approved_by" IS NULL OR "hedge_requests"."company_approved_by" <> "hedge_requests"."requested_by")
);
--> statement-breakpoint
CREATE TABLE "hedges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hedge_ref" text NOT NULL,
	"batch_id" uuid NOT NULL,
	"bank_id" uuid NOT NULL,
	"quote_id" uuid,
	"instrument" "instrument" NOT NULL,
	"currency" text NOT NULL,
	"notional" numeric(20, 6) NOT NULL,
	"executed_rate" numeric(20, 10) NOT NULL,
	"trade_date" date NOT NULL,
	"value_date" date NOT NULL,
	"status" "hedge_status" DEFAULT 'draft' NOT NULL,
	"executed_by" text,
	"approved_by" text,
	"executed_at" timestamp with time zone,
	"approved_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"confirmation_document_id" uuid,
	"terms" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hedges_hedge_ref_unique" UNIQUE("hedge_ref"),
	CONSTRAINT "hedge_notional_positive" CHECK ("hedges"."notional" > 0),
	CONSTRAINT "hedge_dual_control" CHECK ("hedges"."approved_by" IS NULL OR "hedges"."executed_by" IS NULL OR "hedges"."approved_by" <> "hedges"."executed_by")
);
--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"description" text NOT NULL,
	"quantity" numeric(20, 6) DEFAULT '1' NOT NULL,
	"unit_price" numeric(20, 6) NOT NULL,
	"line_total" numeric(20, 6) NOT NULL,
	"tax_rate" numeric(7, 4),
	"tax_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"metadata" jsonb,
	CONSTRAINT "invoice_line_total_nonneg" CHECK ("invoice_lines"."line_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"document_id" uuid,
	"supplier_name" text NOT NULL,
	"supplier_tax_id" text,
	"invoice_number" text NOT NULL,
	"issue_date" date NOT NULL,
	"due_date" date NOT NULL,
	"currency" text NOT NULL,
	"subtotal" numeric(20, 6) NOT NULL,
	"tax_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"stated_total" numeric(20, 6) NOT NULL,
	"computed_total" numeric(20, 6),
	"status" "invoice_status" DEFAULT 'uploaded' NOT NULL,
	"extraction_method" "extraction_provider",
	"extraction_confidence" numeric(5, 4),
	"field_provenance" jsonb,
	"fingerprint" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"confirmed_by" text,
	"confirmed_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_ccy_iso" CHECK ("invoices"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "invoices_total_nonneg" CHECK ("invoices"."stated_total" >= 0),
	CONSTRAINT "invoices_dates_sane" CHECK ("invoices"."due_date" >= "invoices"."issue_date")
);
--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"job_name" text NOT NULL,
	"status" "job_status" NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"duration_ms" integer,
	"attempt" integer DEFAULT 1 NOT NULL,
	"detail" text,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "kyc_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"status" "kyc_status" DEFAULT 'not_started' NOT NULL,
	"ubo_data" jsonb,
	"risk_rating" text,
	"reviewer_id" text,
	"approved_by" text,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kyc_dual_control" CHECK ("kyc_cases"."approved_by" IS NULL OR "kyc_cases"."reviewer_id" IS NULL OR "kyc_cases"."approved_by" <> "kyc_cases"."reviewer_id")
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage_key" text NOT NULL,
	"filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"width" integer,
	"height" integer,
	"size_bytes" integer NOT NULL,
	"alt_ka" text,
	"alt_en" text,
	"credit" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "news" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title_ka" text NOT NULL,
	"title_en" text,
	"summary_ka" text,
	"summary_en" text,
	"body_ka" text,
	"body_en" text,
	"category_id" uuid,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"source_url" text,
	"cover_media_id" uuid,
	"author_id" text,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"seo_title" text,
	"seo_description" text,
	"canonical" text,
	"noindex" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "news_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name_ka" text NOT NULL,
	"name_en" text,
	"order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "news_categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title_ka" text NOT NULL,
	"title_en" text,
	"body_ka" text,
	"body_en" text,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"show_in_footer" boolean DEFAULT false NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"seo_title" text,
	"seo_description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pages_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "payment_obligations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"due_date" date NOT NULL,
	"value_date" date NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"currency" text NOT NULL,
	"status" "obligation_status" DEFAULT 'open' NOT NULL,
	"hedged_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"paid_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "obligation_amount_positive" CHECK ("payment_obligations"."amount" > 0),
	CONSTRAINT "obligation_hedged_lte" CHECK ("payment_obligations"."hedged_amount" >= 0 AND "payment_obligations"."hedged_amount" <= "payment_obligations"."amount"),
	CONSTRAINT "obligation_paid_lte" CHECK ("payment_obligations"."paid_amount" >= 0 AND "payment_obligations"."paid_amount" <= "payment_obligations"."amount")
);
--> statement-breakpoint
CREATE TABLE "quote_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"currency" text NOT NULL,
	"value_date" date NOT NULL,
	"total_notional" numeric(20, 6) NOT NULL,
	"status" "quote_batch_status" DEFAULT 'open' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_locks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"remaining_amount" numeric(20, 6) NOT NULL,
	"locked_rate" numeric(20, 10) NOT NULL,
	"reference_rate" numeric(20, 10) NOT NULL,
	"rate_date" date NOT NULL,
	"source" "rate_source" NOT NULL,
	"spread_bps" numeric(10, 2) DEFAULT '0' NOT NULL,
	"fee_gel" numeric(20, 6) DEFAULT '0' NOT NULL,
	"status" "rate_lock_status" DEFAULT 'quoted' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"locked_by" text,
	"approved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rate_lock_amounts" CHECK ("rate_locks"."amount" > 0 AND "rate_locks"."remaining_amount" >= 0 AND "rate_locks"."remaining_amount" <= "rate_locks"."amount"),
	CONSTRAINT "rate_lock_dual" CHECK ("rate_locks"."approved_by" IS NULL OR "rate_locks"."locked_by" IS NULL OR "rate_locks"."approved_by" <> "rate_locks"."locked_by")
);
--> statement-breakpoint
CREATE TABLE "rate_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rate_date" date NOT NULL,
	"source" "rate_source" NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checksum" text,
	"status" text DEFAULT 'ok' NOT NULL,
	CONSTRAINT "rate_snapshots_rate_date_unique" UNIQUE("rate_date")
);
--> statement-breakpoint
CREATE TABLE "rate_values" (
	"snapshot_id" uuid NOT NULL,
	"code" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"rate" numeric(20, 10) NOT NULL,
	"diff" numeric(20, 10),
	CONSTRAINT "rate_values_snapshot_id_code_pk" PRIMARY KEY("snapshot_id","code"),
	CONSTRAINT "rate_positive" CHECK ("rate_values"."rate" > 0)
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"code" text,
	"title_ka" text NOT NULL,
	"title_en" text,
	"summary_ka" text,
	"summary_en" text,
	"body_ka" text,
	"body_en" text,
	"bullets" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"seo_title" text,
	"seo_description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"user_id" text NOT NULL,
	"active_company_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"impersonated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"allocation_id" uuid NOT NULL,
	"due_date" date NOT NULL,
	"amount" numeric(20, 6) NOT NULL,
	"currency" text NOT NULL,
	"status" "settlement_status" DEFAULT 'scheduled' NOT NULL,
	"paid_at" timestamp with time zone,
	"bank_ref" text,
	"proof_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"training_id" uuid NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"city" text,
	"capacity" integer DEFAULT 24 NOT NULL,
	"registration_closes_at" timestamp with time zone,
	"status" text DEFAULT 'scheduled' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trainings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title_ka" text NOT NULL,
	"title_en" text,
	"level" text DEFAULT 'foundation' NOT NULL,
	"summary_ka" text,
	"summary_en" text,
	"syllabus" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"duration_hours" integer DEFAULT 12 NOT NULL,
	"price_gel" numeric(20, 6) DEFAULT '0' NOT NULL,
	"seats" integer DEFAULT 24 NOT NULL,
	"format" text DEFAULT 'in-person' NOT NULL,
	"language" text DEFAULT 'ka' NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"phone" text,
	"job_title" text,
	"locale" text DEFAULT 'ka' NOT NULL,
	"platform_role" "platform_role" DEFAULT 'none' NOT NULL,
	"banned" boolean DEFAULT false NOT NULL,
	"ban_reason" text,
	"ban_expires" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_quotes" ADD CONSTRAINT "bank_quotes_batch_id_quote_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."quote_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_quotes" ADD CONSTRAINT "bank_quotes_bank_id_banks_id_fk" FOREIGN KEY ("bank_id") REFERENCES "public"."banks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_quotes" ADD CONSTRAINT "bank_quotes_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_quotes" ADD CONSTRAINT "bank_quotes_entered_by_users_id_fk" FOREIGN KEY ("entered_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_invites" ADD CONSTRAINT "company_invites_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_invites" ADD CONSTRAINT "company_invites_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_spans" ADD CONSTRAINT "document_spans_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exposures" ADD CONSTRAINT "exposures_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extraction_runs" ADD CONSTRAINT "extraction_runs_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_allocations" ADD CONSTRAINT "hedge_allocations_hedge_id_hedges_id_fk" FOREIGN KEY ("hedge_id") REFERENCES "public"."hedges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_allocations" ADD CONSTRAINT "hedge_allocations_request_id_hedge_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."hedge_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_allocations" ADD CONSTRAINT "hedge_allocations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_allocations" ADD CONSTRAINT "hedge_allocations_accepted_by_users_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_request_items" ADD CONSTRAINT "hedge_request_items_request_id_hedge_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."hedge_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_request_items" ADD CONSTRAINT "hedge_request_items_obligation_id_payment_obligations_id_fk" FOREIGN KEY ("obligation_id") REFERENCES "public"."payment_obligations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_request_items" ADD CONSTRAINT "hedge_request_items_rate_lock_id_rate_locks_id_fk" FOREIGN KEY ("rate_lock_id") REFERENCES "public"."rate_locks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_requests" ADD CONSTRAINT "hedge_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_requests" ADD CONSTRAINT "hedge_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_requests" ADD CONSTRAINT "hedge_requests_rate_lock_id_rate_locks_id_fk" FOREIGN KEY ("rate_lock_id") REFERENCES "public"."rate_locks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedge_requests" ADD CONSTRAINT "hedge_requests_company_approved_by_users_id_fk" FOREIGN KEY ("company_approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedges" ADD CONSTRAINT "hedges_batch_id_quote_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."quote_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedges" ADD CONSTRAINT "hedges_bank_id_banks_id_fk" FOREIGN KEY ("bank_id") REFERENCES "public"."banks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedges" ADD CONSTRAINT "hedges_quote_id_bank_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."bank_quotes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedges" ADD CONSTRAINT "hedges_executed_by_users_id_fk" FOREIGN KEY ("executed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedges" ADD CONSTRAINT "hedges_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hedges" ADD CONSTRAINT "hedges_confirmation_document_id_documents_id_fk" FOREIGN KEY ("confirmation_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_cases" ADD CONSTRAINT "kyc_cases_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_cases" ADD CONSTRAINT "kyc_cases_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_cases" ADD CONSTRAINT "kyc_cases_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news" ADD CONSTRAINT "news_category_id_news_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."news_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news" ADD CONSTRAINT "news_cover_media_id_media_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news" ADD CONSTRAINT "news_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_obligations" ADD CONSTRAINT "payment_obligations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_obligations" ADD CONSTRAINT "payment_obligations_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_batches" ADD CONSTRAINT "quote_batches_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_locks" ADD CONSTRAINT "rate_locks_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_locks" ADD CONSTRAINT "rate_locks_locked_by_users_id_fk" FOREIGN KEY ("locked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_locks" ADD CONSTRAINT "rate_locks_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_values" ADD CONSTRAINT "rate_values_snapshot_id_rate_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."rate_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_allocation_id_hedge_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."hedge_allocations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_proof_document_id_documents_id_fk" FOREIGN KEY ("proof_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_training_id_trainings_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "approvals_entity_idx" ON "approvals" USING btree ("entity_type","entity_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "approvals_one_pending_uq" ON "approvals" USING btree ("entity_type","entity_id","step") WHERE "approvals"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "audit_company_idx" ON "audit_log" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "audit_log" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bank_quote_ref_uq" ON "bank_quotes" USING btree ("batch_id","bank_id","quote_ref");--> statement-breakpoint
CREATE INDEX "bank_quote_batch_idx" ON "bank_quotes" USING btree ("batch_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "companies_country_tax_uq" ON "companies" USING btree ("country","tax_id");--> statement-breakpoint
CREATE INDEX "companies_status_idx" ON "companies" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "company_invite_token_uq" ON "company_invites" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "company_invites_email_idx" ON "company_invites" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "company_member_uq" ON "company_members" USING btree ("company_id","user_id");--> statement-breakpoint
CREATE INDEX "company_member_user_idx" ON "company_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "document_spans_doc_idx" ON "document_spans" USING btree ("document_id","page");--> statement-breakpoint
CREATE INDEX "documents_company_idx" ON "documents" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE INDEX "documents_status_idx" ON "documents" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "documents_company_sha_uq" ON "documents" USING btree ("company_id","sha256");--> statement-breakpoint
CREATE UNIQUE INDEX "exposure_bucket_uq" ON "exposures" USING btree ("company_id","currency","bucket_start");--> statement-breakpoint
CREATE INDEX "extraction_document_idx" ON "extraction_runs" USING btree ("document_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "allocation_hedge_request_uq" ON "hedge_allocations" USING btree ("hedge_id","request_id");--> statement-breakpoint
CREATE INDEX "allocation_company_idx" ON "hedge_allocations" USING btree ("company_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "hedge_request_item_uq" ON "hedge_request_items" USING btree ("request_id","obligation_id");--> statement-breakpoint
CREATE INDEX "hedge_requests_company_idx" ON "hedge_requests" USING btree ("company_id","status");--> statement-breakpoint
CREATE INDEX "hedge_requests_pipeline_idx" ON "hedge_requests" USING btree ("currency","value_date","status");--> statement-breakpoint
CREATE INDEX "hedges_status_idx" ON "hedges" USING btree ("status","value_date");--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_line_no_uq" ON "invoice_lines" USING btree ("invoice_id","line_no");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_fingerprint_uq" ON "invoices" USING btree ("company_id","fingerprint");--> statement-breakpoint
CREATE INDEX "invoices_company_status_idx" ON "invoices" USING btree ("company_id","status","due_date");--> statement-breakpoint
CREATE INDEX "job_runs_name_idx" ON "job_runs" USING btree ("job_name","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "kyc_company_uq" ON "kyc_cases" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "news_status_pub_idx" ON "news" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "news_category_idx" ON "news" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "obligations_timeline_idx" ON "payment_obligations" USING btree ("company_id","currency","due_date","status");--> statement-breakpoint
CREATE INDEX "quote_batches_open_idx" ON "quote_batches" USING btree ("currency","value_date","status");--> statement-breakpoint
CREATE INDEX "rate_locks_company_idx" ON "rate_locks" USING btree ("company_id","status");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_exp_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "settlement_due_idx" ON "settlements" USING btree ("status","due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "settlement_bank_ref_uq" ON "settlements" USING btree ("bank_ref");--> statement-breakpoint
CREATE INDEX "training_sessions_start_idx" ON "training_sessions" USING btree ("start_at");--> statement-breakpoint
CREATE INDEX "users_platform_role_idx" ON "users" USING btree ("platform_role");--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "verifications" USING btree ("identifier");