CREATE TABLE billing_plans (
  stripe_account_id text NOT NULL,
  live_mode boolean NOT NULL,
  stripe_price_id text NOT NULL,
  stripe_product_id text NOT NULL,
  CONSTRAINT billing_plans_stripe_account_id_live_mode_stripe_price_id_pk
    PRIMARY KEY (stripe_account_id, live_mode, stripe_price_id),
  CONSTRAINT billing_plans_stripe_ids CHECK (
    stripe_account_id ~ '^acct_[A-Za-z0-9]+$'
    AND stripe_price_id ~ '^price_[A-Za-z0-9_]+$'
    AND stripe_product_id ~ '^prod_[A-Za-z0-9_]+$'
  )
);
