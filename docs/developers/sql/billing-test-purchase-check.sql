-- P4. Test database only. Substitute the Checkout Session ID, invoice ID
-- and Stripe account ID for the same Test purchase. Never enter secrets.
WITH target AS (
  SELECT 'cs_test_REPLACE' AS checkout_id,
         'in_REPLACE' AS invoice_id,
         'acct_REPLACE' AS account_id
)
SELECT r.payment_status AS receipt_status,
       c.billing_id IS NOT NULL AS test_owner_linked,
       p.id IS NOT NULL AS period_saved,
       p.plan_key,
       p.module_key,
       p.starts_at AT TIME ZONE 'UTC' AS starts_utc,
       p.ends_at AT TIME ZONE 'UTC' AS ends_utc
FROM target t
LEFT JOIN (billing_checkout_receipts r
  JOIN billing_stripe_customers c ON c.request_id = r.customer_link AND c.live_mode = false)
  ON r.session_id = t.checkout_id
LEFT JOIN billing_module_access_periods p ON p.billing_id = c.billing_id
  AND p.live_mode = false AND p.stripe_account_id = t.account_id
  AND p.source_reference = t.invoice_id AND p.module_key = 'building-standards';
