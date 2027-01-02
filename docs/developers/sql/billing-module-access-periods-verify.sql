-- Read-only. Expect 10 required columns, 7 validated constraints and 3 valid
-- indexes. Review definitions below. A new installation has zero history rows.
WITH target AS (
  SELECT 'public.billing_module_access_periods'::regclass AS relation
)
SELECT current_database() AS database_name,
       (SELECT count(*) FROM pg_attribute
        WHERE attrelid = relation AND attnum > 0 AND NOT attisdropped AND attnotnull) AS required_columns,
       (SELECT count(*) FROM pg_constraint
        WHERE conrelid = relation AND contype IN ('p', 'u', 'f', 'c') AND convalidated) AS validated_constraints,
       (SELECT count(*) FROM pg_index
        WHERE indrelid = relation AND indisvalid) AS valid_indexes,
       (SELECT count(*) FROM public.billing_module_access_periods) AS history_rows
FROM target;

SELECT conname AS name, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'public.billing_module_access_periods'::regclass
  AND contype IN ('p', 'u', 'f', 'c')
UNION ALL
SELECT indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'billing_module_access_periods'
ORDER BY name;
