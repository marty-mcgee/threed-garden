CREATE TABLE billing_checkout_receipts (
  session_id text PRIMARY KEY,
  customer_link uuid NOT NULL REFERENCES billing_stripe_customers(request_id) ON DELETE CASCADE,
  subscription_id text NOT NULL,
  payment_status text NOT NULL,
  event_created integer NOT NULL
);
