-- Enforce at the database level that at most one token can be CALLED per counter and queueDate.
CREATE UNIQUE INDEX IF NOT EXISTS "Token_one_called_per_counter_date_key"
ON "Token" ("counterId", "queueDate")
WHERE "status" = 'CALLED';
