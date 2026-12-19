-- Outside sports app connections: OAuth links (Polar, WHOOP), self-reported
-- profile links and IDs (Hudl, MaxPreps, Opendorse, NCAA ID), and file import batches.
-- Additive only. No existing table or row changes.
CREATE TABLE IF NOT EXISTS "external_provider_connections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL REFERENCES "athletes"("id") ON DELETE CASCADE,
  "provider" text NOT NULL,
  "status" text DEFAULT 'connected' NOT NULL,
  "external_user_id" text,
  "scopes" text,
  "access_token_sealed" text,
  "refresh_token_sealed" text,
  "token_expires_at" timestamp with time zone,
  "connected_by_user_id" uuid REFERENCES "users"("id"),
  "consented_at" timestamp with time zone NOT NULL,
  "last_sync_at" timestamp with time zone,
  "last_sync_status" text,
  "last_error_code" text,
  "disconnected_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "external_provider_connections_status_chk"
    CHECK ("status" IN ('connected', 'self_reported', 'authorization_expired', 'error', 'disconnected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "external_provider_connections_athlete_provider_uidx"
  ON "external_provider_connections" ("athlete_id", "provider");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "external_provider_connections_provider_user_uidx"
  ON "external_provider_connections" ("provider", "external_user_id")
  WHERE "status" = 'connected' AND "external_user_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "external_provider_connections_status_idx"
  ON "external_provider_connections" ("provider", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "external_import_batches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL REFERENCES "athletes"("id") ON DELETE CASCADE,
  "provider" text NOT NULL,
  "kind" text NOT NULL,
  "file_sha256" text NOT NULL,
  "file_bytes" integer NOT NULL,
  "rows_read" integer DEFAULT 0 NOT NULL,
  "rows_used" integer DEFAULT 0 NOT NULL,
  "rows_skipped" integer DEFAULT 0 NOT NULL,
  "signals_written" integer DEFAULT 0 NOT NULL,
  "status" text NOT NULL,
  "error_code" text,
  "created_by_user_id" uuid REFERENCES "users"("id"),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "external_import_batches_status_chk" CHECK ("status" IN ('completed', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "external_import_batches_athlete_idx"
  ON "external_import_batches" ("athlete_id", "created_at");
