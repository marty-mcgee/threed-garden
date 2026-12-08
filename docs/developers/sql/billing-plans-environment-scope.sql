BEGIN;

ALTER TABLE billing_plans
  DROP CONSTRAINT billing_plans_stripe_account_id_live_mode_stripe_price_id_pk,
  DROP CONSTRAINT billing_plans_stripe_ids,
  DROP COLUMN stripe_account_id,
  ADD CONSTRAINT billing_plans_live_mode_stripe_price_id_pk
    PRIMARY KEY (live_mode, stripe_price_id),
  ADD CONSTRAINT billing_plans_stripe_ids CHECK (
    char_length(btrim(stripe_price_id)) BETWEEN 1 AND 255
    AND char_length(btrim(stripe_product_id)) BETWEEN 1 AND 255
  );

COMMIT;
