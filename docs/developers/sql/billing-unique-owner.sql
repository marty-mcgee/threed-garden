-- Review any conflicting account IDs before applying this migration:
-- SELECT user_id, array_agg(id ORDER BY id) AS account_ids
-- FROM billing GROUP BY user_id HAVING count(*) > 1;
BEGIN;

ALTER TABLE billing ADD CONSTRAINT billing_user_id_unique UNIQUE (user_id);
DROP INDEX IF EXISTS billing_owner_idx;

COMMIT;
