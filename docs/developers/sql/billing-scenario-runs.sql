BEGIN;
CREATE TABLE billing_scenario_runs (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  project_id integer NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  scenario_id integer REFERENCES threed_scenarios(id) ON DELETE SET NULL,
  name text NOT NULL,
  steps jsonb NOT NULL,
  status text NOT NULL DEFAULT 'open',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CONSTRAINT billing_scenario_runs_steps CHECK
    (jsonb_typeof(steps) = 'array' AND jsonb_array_length(steps) BETWEEN 1 AND 100),
  CONSTRAINT billing_scenario_runs_lifecycle CHECK
    ((status = 'open' AND ended_at IS NULL) OR
     (status IN ('completed','failed','cancelled') AND ended_at IS NOT NULL))
);
CREATE INDEX billing_scenario_runs_owner_started ON billing_scenario_runs(user_id, started_at);
CREATE INDEX billing_scenario_runs_project ON billing_scenario_runs(project_id);
COMMIT;

