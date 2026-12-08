import type Stripe from 'stripe';

export function isSubscriberPrice(price: Stripe.Price, liveMode: boolean) {
  return price.livemode === liveMode && price.active && price.recurring?.usage_type === 'licensed' &&
    price.billing_scheme === 'per_unit' && !price.transform_quantity && price.currency === 'usd' &&
    price.unit_amount !== null;
}
