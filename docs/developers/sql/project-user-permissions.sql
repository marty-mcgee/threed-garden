BEGIN;

CREATE TABLE project_user_permissions (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  project_id integer REFERENCES project(id) ON DELETE CASCADE,
  role text NOT NULL,
  CONSTRAINT project_user_permissions_role CHECK (role IN ('contributor', 'editor'))
);

CREATE UNIQUE INDEX project_user_permissions_specific
  ON project_user_permissions (user_id, project_id) WHERE project_id IS NOT NULL;
CREATE UNIQUE INDEX project_user_permissions_all
  ON project_user_permissions (user_id) WHERE project_id IS NULL;

COMMIT;
