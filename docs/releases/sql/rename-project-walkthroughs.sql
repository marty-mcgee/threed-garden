-- Existing installations only. Run in the App schema during the code cutover.
-- PostgreSQL keeps the associated sequence, constraints, grants and indexes.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $rename$
DECLARE
  singular regclass := to_regclass('threed_walkthrough');
  plural regclass := to_regclass('threed_walkthroughs');
  destination regclass := to_regclass('project_walkthroughs');
BEGIN
  IF num_nonnulls(singular, plural, destination) <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one walkthrough table. Check the schema and conflicting names.';
  END IF;
  IF singular IS NOT NULL THEN
    ALTER TABLE threed_walkthrough RENAME TO project_walkthroughs;
  ELSIF plural IS NOT NULL THEN
    ALTER TABLE threed_walkthroughs RENAME TO project_walkthroughs;
  END IF;
END;
$rename$;
COMMIT;
