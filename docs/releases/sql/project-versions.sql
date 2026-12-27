BEGIN;

CREATE TABLE project_version (
  id serial PRIMARY KEY,
  project_id integer NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  snapshot jsonb NOT NULL,
  preview text,
  CONSTRAINT project_version_format CHECK (snapshot ? 'version' AND snapshot->'version' = '1'::jsonb),
  CONSTRAINT project_version_preview CHECK (length(preview) <= 65536)
);

CREATE INDEX project_version_history ON project_version (owner_id, project_id, id);

COMMIT;
