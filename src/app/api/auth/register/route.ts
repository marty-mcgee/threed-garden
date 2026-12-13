import { tryParseInput } from '@/libraries/utils/input-validation';
import { parsePublicSignupInput } from '@/libraries/auth/signup-contract';
import { registerAccount, RegistrationConflict } from '@/libraries/auth/register';
import { registrationEnabled, registrationPausedMessage, RegistrationPaused } from '@/libraries/auth/registration-policy';
import { enforceSignupLimit, getSignupProtection, isLocalSignup, signupClientIp, SignupProtectionError, signupUnavailableMessage, verifySignupChallenge } from '@/libraries/auth/signup-protection';

export const runtime = 'nodejs';
const json = (body: unknown, status: number, retryAfter?: number) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}) },
});

export async function POST(request: Request) {
  if (!registrationEnabled) return json({ error: registrationPausedMessage }, 403);
  const url = new URL(request.url);
  if (request.headers.get('origin') !== url.origin) {
    return json({ error: 'Invalid request origin.' }, 403);
  }
  const protection = getSignupProtection();
  if (protection.mode === 'unavailable' || protection.mode === 'local' && !isLocalSignup(url)
    || protection.mode === 'protected' && url.hostname !== protection.hostname) {
    return json({ error: signupUnavailableMessage }, 503);
  }
  // Bound the actual streamed body, not only its optional Content-Length header.
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'Invalid signup details.' }, 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    if (protection.mode === 'protected') {
      await enforceSignupLimit(protection, 'ip', signupClientIp(request.headers));
    }
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4096) { await reader.cancel(); return json({ error: 'Signup details are too large.' }, 413); }
      chunks.push(value);
    }
    const parsed = tryParseInput(parsePublicSignupInput, JSON.parse(Buffer.concat(chunks).toString('utf8')));
    if (!parsed.success) return json({ error: 'Enter a name, valid email, and password of at least 8 characters (maximum 72 UTF-8 bytes).' }, 400);
    if (protection.mode === 'protected') {
      await verifySignupChallenge(protection, parsed.data.challengeToken);
      await enforceSignupLimit(protection, 'email', parsed.data.account.email);
    }
    await registerAccount(parsed.data.account);
    return json({ created: true }, 201);
  } catch (error) {
    if (error instanceof RegistrationPaused) return json({ error: registrationPausedMessage }, 403);
    if (error instanceof SignupProtectionError) return json({ error: error.message }, error.status, error.retryAfter);
    if (error instanceof SyntaxError) return json({ error: 'Invalid signup details.' }, 400);
    if (error instanceof RegistrationConflict) return json({ error: 'Unable to create this account. Try signing in or use another email.' }, 409);
    return json({ error: 'Account creation could not be completed. Please try again.' }, 503);
  } finally { reader.releaseLock(); }
}
