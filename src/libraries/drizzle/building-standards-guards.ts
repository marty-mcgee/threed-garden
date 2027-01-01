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

export const advisorGuards = [
  `CREATE FUNCTION public.building_advisor_check_update() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $body$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.id IS DISTINCT FROM OLD.id
    OR NEW.revision IS DISTINCT FROM OLD.revision + 1 THEN
    RAISE EXCEPTION 'Keep the session owner and identity and advance the revision once' USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$body$;`,
  `CREATE TRIGGER building_advisor_revision_guard
BEFORE UPDATE ON public.building_advisor_sessions
FOR EACH ROW EXECUTE FUNCTION public.building_advisor_check_update();`,
  `CREATE FUNCTION public.building_advisor_check_project() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $body$
BEGIN
  PERFORM 1 FROM public.building_advisor_sessions s
    JOIN public.project p ON p.user_id = s.user_id
    WHERE s.id = NEW.session_id AND p.id = NEW.project_id
    FOR SHARE OF p;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Advisor session and Project must have the same owner' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$body$;`,
  `CREATE TRIGGER building_advisor_project_guard
BEFORE INSERT OR UPDATE ON public.building_advisor_projects
FOR EACH ROW EXECUTE FUNCTION public.building_advisor_check_project();`,
];

export async function installBuildingStandardsGuards(execute: (statement: SQL) => PromiseLike<unknown>) {
  for (const statement of [...buildingStandardsGuards, relationshipGuard, ...advisorGuards]) await execute(sql.raw(statement));
}
