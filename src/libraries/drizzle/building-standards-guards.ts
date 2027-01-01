import { sql, type SQL } from 'drizzle-orm';

// Drizzle Kit generates tables and constraints. Fresh installs also need the
// same cross-row protections as the operator migration.
export const buildingStandardsGuards = [
  `CREATE FUNCTION public.building_check_parent() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $body$
DECLARE
  ancestor integer := NEW.parent_id;
  visited integer[] := ARRAY[NEW.id];
BEGIN
  WHILE ancestor IS NOT NULL LOOP
    IF ancestor = ANY(visited) THEN
      RAISE EXCEPTION 'Circular building jurisdiction' USING ERRCODE = '23514';
    END IF;
    visited := array_append(visited, ancestor);
    SELECT parent_id INTO ancestor FROM public.building_jurisdictions
      WHERE id = ancestor FOR SHARE;
  END LOOP;
  RETURN NEW;
END;
$body$;`,
  `CREATE TRIGGER building_parent_guard
AFTER INSERT OR UPDATE OF parent_id, id ON public.building_jurisdictions
FOR EACH ROW EXECUTE FUNCTION public.building_check_parent();`,
  `CREATE FUNCTION public.building_check_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $body$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.review_status IN ('published', 'withdrawn', 'superseded') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Keep historical building citations' USING ERRCODE = '23514';
    END IF;
    IF (to_jsonb(NEW) - 'review_status' - 'reviewer_id') IS DISTINCT FROM
       (to_jsonb(OLD) - 'review_status' - 'reviewer_id')
       OR (NEW.reviewer_id IS NOT NULL AND NEW.reviewer_id IS DISTINCT FROM OLD.reviewer_id)
       OR (NEW.review_status <> OLD.review_status AND
          (OLD.review_status <> 'published' OR NEW.review_status NOT IN ('withdrawn', 'superseded'))) THEN
      RAISE EXCEPTION 'Create a new building citation revision' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF NEW.review_status <> 'draft' AND NEW.reviewer_id IS NULL AND
     (TG_OP = 'INSERT' OR OLD.review_status <> NEW.review_status) THEN
    RAISE EXCEPTION 'A reviewer is required' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$body$;`,
  `CREATE TRIGGER building_editions_revision_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.building_standard_editions
FOR EACH ROW EXECUTE FUNCTION public.building_check_revision();`,
  `CREATE TRIGGER building_provisions_revision_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.building_standard_provisions
FOR EACH ROW EXECUTE FUNCTION public.building_check_revision();`,
  `CREATE TRIGGER building_adoptions_revision_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.building_standard_adoptions
FOR EACH ROW EXECUTE FUNCTION public.building_check_revision();`,
];

export const relationshipGuard = `CREATE TRIGGER building_relationships_revision_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.building_standard_relationships
FOR EACH ROW EXECUTE FUNCTION public.building_check_revision();`;

export async function installBuildingStandardsGuards(execute: (statement: SQL) => PromiseLike<unknown>) {
  for (const statement of [...buildingStandardsGuards, relationshipGuard]) await execute(sql.raw(statement));
}
