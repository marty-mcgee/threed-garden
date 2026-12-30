-- Operator-reviewed prerequisite for saving version-21 Designs with Window and Door frame positions.
-- This widens the existing constraint and preserves all saved Design documents.
-- Retain the widened constraint after an App rollback. Older builds cannot read v21 Designs.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
ALTER TABLE "threed_designs" DROP CONSTRAINT "threed_designs_document_valid";
ALTER TABLE "threed_designs" ADD CONSTRAINT "threed_designs_document_valid" CHECK (
  coalesce(jsonb_typeof("document") = 'object'
    AND "document"->>'format' = 'threed-home-design'
    AND "document"->>'units' = 'metres'
    AND "document"->'version' = to_jsonb("format_version")
    AND "format_version" IN (5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21)
    AND "document"->>'name' = "name"
    AND length(trim("name")) > 0, false)
);
COMMIT;
