-- Manual directory import reviewed 2026-12-31. Test first, then Production.
-- Verify the selected target. Run the whole file and expect 16 rows in the final result.
-- Preserves exact matches. Any conflicting key, name or URL aborts the transaction.
-- No document content, access credentials, licensing claims or Project changes.
-- Requires building-standards-v0.56.0.sql. Organization websites only.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
LOCK TABLE public.building_authorities IN SHARE ROW EXCLUSIVE MODE;

DO $import$
DECLARE
  source record;
  added integer := 0;
BEGIN
  FOR source IN SELECT * FROM (VALUES
    ('us-hud', 'U.S. Department of Housing and Urban Development', 'https://www.hud.gov/'),
    ('us-fema', 'Federal Emergency Management Agency', 'https://www.fema.gov/'),
    ('us-doe', 'U.S. Department of Energy', 'https://www.energy.gov/'),
    ('us-doj', 'U.S. Department of Justice', 'https://www.justice.gov/'),
    ('us-icc', 'International Code Council', 'https://www.iccsafe.org/'),
    ('us-nfpa', 'National Fire Protection Association', 'https://www.nfpa.org/'),
    ('us-asce', 'American Society of Civil Engineers', 'https://www.asce.org/'),
    ('us-ashrae', 'ASHRAE', 'https://www.ashrae.org/'),
    ('us-astm', 'ASTM International', 'https://www.astm.org/'),
    ('us-awc', 'American Wood Council', 'https://awc.org/'),
    ('us-aci', 'American Concrete Institute', 'https://www.concrete.org/'),
    ('us-aisc', 'American Institute of Steel Construction', 'https://www.aisc.org/'),
    ('us-iapmo', 'International Association of Plumbing and Mechanical Officials', 'https://www.iapmo.org/'),
    ('us-ca-cbsc', 'California Building Standards Commission', 'https://www.dgs.ca.gov/bsc/'),
    ('us-or-bcd', 'Oregon Building Codes Division', 'https://www.oregon.gov/bcd/'),
    ('us-az-leg', 'Arizona State Legislature', 'https://www.azleg.gov/')
  ) AS sources(authority_key, name, official_url)
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.building_authorities a
      WHERE (a.authority_key = source.authority_key
        OR lower(btrim(a.name)) = lower(source.name)
        OR lower(rtrim(a.official_url, '/')) = lower(rtrim(source.official_url, '/')))
        AND (a.authority_key, a.name, a.official_url)
          IS DISTINCT FROM (source.authority_key, source.name, source.official_url)
    ) THEN
      RAISE EXCEPTION 'Conflicting Building Standards authority %. Review existing data before importing.', source.authority_key;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.building_authorities WHERE authority_key = source.authority_key) THEN
      INSERT INTO public.building_authorities (authority_key, name, official_url)
        VALUES (source.authority_key, source.name, source.official_url);
      added := added + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'Inserted % authorities. Preserved % exact matches.', added, 16 - added;
END;
$import$;

COMMIT;

-- Expect 16 rows.
SELECT authority_key, name, official_url
FROM public.building_authorities
WHERE authority_key IN (
  'us-hud',
  'us-fema',
  'us-doe',
  'us-doj',
  'us-icc',
  'us-nfpa',
  'us-asce',
  'us-ashrae',
  'us-astm',
  'us-awc',
  'us-aci',
  'us-aisc',
  'us-iapmo',
  'us-ca-cbsc',
  'us-or-bcd',
  'us-az-leg'
)
ORDER BY authority_key;
