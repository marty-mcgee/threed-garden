-- Apply after project-versions.sql.
BEGIN;

CREATE TABLE project_comment (
  id serial PRIMARY KEY,
  project_id integer NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  author_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  version_id integer REFERENCES project_version(id) ON DELETE SET NULL,
  request_key uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT project_comment_request UNIQUE (author_id, request_key),
  CONSTRAINT project_comment_length CHECK (length(btrim(body)) BETWEEN 1 AND 2000)
);
CREATE INDEX project_comment_thread ON project_comment (project_id, owner_id, id);

CREATE TABLE project_comment_read (
  comment_id integer NOT NULL REFERENCES project_comment(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  CONSTRAINT project_comment_reader UNIQUE (user_id, comment_id)
);

COMMIT;
