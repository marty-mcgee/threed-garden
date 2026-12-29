-- Fresh installations only. For existing tables use rename-project-walkthroughs.sql instead.
-- Personal rows have a user, Project rows have a Project, global rows have neither.
CREATE TABLE project_walkthroughs (
  id serial PRIMARY KEY,
  user_id text REFERENCES "user"(id) ON DELETE CASCADE,
  project_id integer REFERENCES project(id) ON DELETE CASCADE,
  name varchar(96) NOT NULL,
  objective text NOT NULL,
  hints jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  CONSTRAINT walkthrough_scope CHECK (num_nonnulls(user_id, project_id) <= 1)
);
CREATE INDEX walkthrough_owner ON project_walkthroughs(user_id, project_id);
