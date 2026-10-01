-- Additive, local-development candidate. Older deliveries have no bound ACK and
-- remain excluded from the Athlete Graph recruiting projection.
ALTER TABLE "recruiting_transfer_outbox"
  ADD COLUMN IF NOT EXISTS "bound_ack" jsonb;
