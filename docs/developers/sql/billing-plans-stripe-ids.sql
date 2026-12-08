BEGIN;

ALTER TABLE billing_plans
  DROP CONSTRAINT billing_plans_stripe_ids,
  ADD CONSTRAINT billing_plans_stripe_ids CHECK (
    char_length(btrim(stripe_account_id)) BETWEEN 1 AND 255
    AND char_length(btrim(stripe_price_id)) BETWEEN 1 AND 255
    AND char_length(btrim(stripe_product_id)) BETWEEN 1 AND 255
  );

COMMIT;
