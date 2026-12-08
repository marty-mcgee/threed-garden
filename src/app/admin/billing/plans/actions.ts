'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/libraries/auth';
import Stripe from 'stripe';
import { billingPlanError, changeBillingPlan } from '@/libraries/services/billing/plans';

export async function saveBillingPlan(form: FormData) {
  const actorId = (await auth())?.user?.id;
  if (!actorId) return { error: 'Sign in required.' };
  try {
    await changeBillingPlan(actorId, form);
  } catch (error) {
    const action = form.get('action');
    if (action === 'publishPrice' || action === 'unpublishPrice') {
      const stripeError = error instanceof Stripe.errors.StripeError ? error : undefined;
      console.error('Billing Plans action failed', {
        action,
        errorClass: error instanceof Error ? error.constructor.name : undefined,
        stripeStatus: stripeError?.statusCode,
        stripeRequestId: stripeError?.requestId && /^req_[A-Za-z0-9]+$/.test(stripeError.requestId)
          ? stripeError.requestId : undefined,
      });
    }
    return { error: billingPlanError(error) };
  }
  const action = form.get('action');
  if (action === 'publishPrice' || action === 'unpublishPrice') revalidatePath('/plans');
  revalidatePath('/admin/billing/plans');
  return { error: null };
}
