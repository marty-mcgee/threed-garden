'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/libraries/auth';
import { billingPlanError, changeBillingPlan } from '@/libraries/services/billing/plans';

export async function saveBillingPlan(form: FormData) {
  const actorId = (await auth())?.user?.id;
  if (!actorId) return { error: 'Sign in required.' };
  try {
    await changeBillingPlan(actorId, form);
  } catch (error) {
    return { error: billingPlanError(error) };
  }
  revalidatePath('/admin/billing/plans');
  return { error: null };
}
