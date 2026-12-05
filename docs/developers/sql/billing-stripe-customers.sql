BEGIN;

CREATE TABLE billing_stripe_customers (
  request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  billing_id integer NOT NULL REFERENCES billing(id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL,
  live_mode boolean NOT NULL,
  customer_id text,
  owner_name text,
  owner_email text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT billing_stripe_account_scope UNIQUE (billing_id, stripe_account_id, live_mode),
  CONSTRAINT billing_stripe_customer_scope UNIQUE (stripe_account_id, live_mode, customer_id)
);

COMMIT;
