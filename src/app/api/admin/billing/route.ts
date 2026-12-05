import { auth } from '@/libraries/auth';
import { listAvailableOwners, listPaidAccounts, mutatePaidAccounts, ownerConflictMessage } from '@/libraries/services/billing/admin';
import { databaseFailure } from '@/libraries/services/learn/database-failure';
import { UserAdminError } from '@/libraries/services/users/admin';
import { readUserRequest, userResponse } from '@/libraries/services/users/http';
import { InputValidationError } from '@/libraries/utils/input-validation';

export const dynamic = 'force-dynamic';

async function handle(request: Request, method: 'GET' | 'POST' | 'PATCH' | 'DELETE') {
  try {
    const actor = (await auth())?.user?.id;
    if (!actor) return userResponse({ error: 'Sign in required.' }, 401);
    if (method === 'GET') {
      const { view, ...params } = Object.fromEntries(new URL(request.url).searchParams);
      if (view === 'available-owners') return userResponse(await listAvailableOwners(actor, params));
      if (view !== undefined) throw new InputValidationError();
      return userResponse(await listPaidAccounts(actor, params));
    }
    const rows = await mutatePaidAccounts(actor, method, await readUserRequest(request, 32768));
    return userResponse({ data: rows }, method === 'POST' ? 201 : 200);
  } catch (error) {
    if (error instanceof UserAdminError) return userResponse({ error: error.message }, error.status);
    const failure = databaseFailure(error);
    if (failure?.code === '23505' && failure.constraint === 'billing_user_id_unique') return userResponse({ error: ownerConflictMessage }, 409);
    if (error instanceof InputValidationError || error instanceof SyntaxError) return userResponse({ error: 'Invalid Paid Account request.' }, 400);
    return userResponse({ error: 'Billing is unavailable. Refresh the list to check the saved accounts.' }, 503);
  }
}

export const GET = (request: Request) => handle(request, 'GET');
export const POST = (request: Request) => handle(request, 'POST');
export const PATCH = (request: Request) => handle(request, 'PATCH');
export const DELETE = (request: Request) => handle(request, 'DELETE');
