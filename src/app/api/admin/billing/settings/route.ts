import { auth } from '@/libraries/auth';
import { saveStripeLiveMode } from '@/libraries/services/billing/stripe-mode';
import { UserAdminError } from '@/libraries/services/users/admin';
import { readUserRequest, userResponse } from '@/libraries/services/users/http';
import { InputValidationError } from '@/libraries/utils/input-validation';

export async function PUT(request: Request) {
  try {
    const actorId = (await auth())?.user?.id;
    if (!actorId) return userResponse({ error: 'Sign in required.' }, 401);
    return userResponse(await saveStripeLiveMode(actorId, await readUserRequest(request)));
  } catch (error) {
    if (error instanceof UserAdminError) return userResponse({ error: error.message }, error.status);
    if (error instanceof InputValidationError || error instanceof SyntaxError) {
      return userResponse({ error: 'Choose Test or Live for Stripe billing.' }, 400);
    }
    return userResponse({ error: 'Unable to save the Stripe billing mode. Refresh Billing and retry.' }, 503);
  }
}
