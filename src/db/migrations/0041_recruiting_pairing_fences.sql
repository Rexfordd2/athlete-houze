-- Local-development pairing revocation fence. It also covers disconnects
-- received before the first identity exists, so a delayed code cannot relink.
CREATE TABLE IF NOT EXISTS "recruiting_pairing_fences" (
  "external_account_id" uuid PRIMARY KEY,
  "disconnected_at" timestamp with time zone NOT NULL DEFAULT now()
);
