BEGIN;

CREATE TABLE billing (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE INDEX billing_owner_idx ON billing(user_id);

COMMIT;
