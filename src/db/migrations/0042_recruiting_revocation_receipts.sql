-- Persist an outbound revoke operation across lost acknowledgements.
ALTER TABLE "recruiting_pairing_fences"
  ADD COLUMN IF NOT EXISTS "outbound_revocation_id" uuid,
  ADD COLUMN IF NOT EXISTS "outbound_confirmed_at" timestamp with time zone;
