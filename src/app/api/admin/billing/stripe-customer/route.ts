import { auth } from '@/libraries/auth';
import { createBillingCustomer } from '@/libraries/services/billing/stripe-customers';
import { UserAdminError } from '@/libraries/services/users/admin';
import { readUserRequest, userResponse } from '@/libraries/services/users/http';
import { InputValidationError } from '@/libraries/utils/input-validation';

export async function POST(request: Request) {
  try {
    const actor = (await auth())?.user?.id;
    if (!actor) return userResponse({ error: 'Sign in required.' }, 401);
    const result = await createBillingCustomer(actor, await readUserRequest(request));
    return userResponse(result);
  } catch (error) {
    if (error instanceof UserAdminError) return userResponse({ error: error.message }, error.status);
    if (error instanceof InputValidationError || error instanceof SyntaxError) return userResponse({ error: 'Invalid Paid Account request.' }, 400);
    return userResponse({ error: 'Unable to confirm the Stripe Customer. Check the Stripe configuration and retry this account.' }, 503);
  }
}
