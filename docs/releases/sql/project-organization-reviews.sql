BEGIN;

CREATE TABLE project_organization (
  project_id integer NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 1,
  details jsonb NOT NULL,
  CONSTRAINT project_organization_owner UNIQUE (owner_id, project_id),
  CONSTRAINT project_organization_revision CHECK (revision > 0)
);

CREATE TABLE project_review (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id integer NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  reviewer_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  proposal jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  decision text,
  feedback text,
  decided_at timestamptz,
  CONSTRAINT project_review_people CHECK (owner_id <> reviewer_id),
  CONSTRAINT project_review_expiry CHECK (expires_at > created_at),
  CONSTRAINT project_review_decision CHECK (
    (decision IS NULL AND decided_at IS NULL AND feedback IS NULL) OR
    (decision IS NOT NULL AND decision IN ('approved', 'changes') AND decided_at IS NOT NULL)
  )
);
CREATE INDEX project_review_owner ON project_review (owner_id, project_id);

COMMIT;
