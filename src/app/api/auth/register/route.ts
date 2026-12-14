import { tryParseInput } from '@/libraries/utils/input-validation';
import { parseSignupSubmission } from '@/libraries/auth/signup-contract';
import { registerAccount, RegistrationConflict } from '@/libraries/auth/register';
import { registrationEnabled, registrationPausedMessage, RegistrationPaused } from '@/libraries/auth/registration-policy';
import { enforceSignupLimit, getSignupProtection, isLocalSignup, signupClientIp, SignupProtectionError, signupUnavailableMessage, verifySignupChallenge } from '@/libraries/auth/signup-protection';
import { completeVerifiedSignup, getSignupEmailVerification, requestSignupCode, SignupCodeInvalid } from '@/libraries/auth/signup-email-verification';

export const runtime = 'nodejs';

const json = (body: unknown, status: number, retryAfter?: number) => Response.json(body, {
  status,
  headers: {
    'Cache-Control': 'no-store',
    ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}),
  },
});

export async function POST(request: Request) {
  if (!registrationEnabled) return json({ error: registrationPausedMessage }, 403);
  const url = new URL(request.url);
  if (request.headers.get('origin') !== url.origin) {
    return json({ error: 'Invalid request origin.' }, 403);
  }
  const protection = getSignupProtection();
  const verification = getSignupEmailVerification();
  if (verification.mode === 'unavailable' || protection.mode === 'unavailable'
    || verification.mode === 'enabled' && protection.mode !== 'protected'
    || protection.mode === 'local' && !isLocalSignup(url)
    || protection.mode === 'protected' && url.hostname !== protection.hostname) {
    return json({ error: signupUnavailableMessage }, 503);
  }

  // Bound the actual streamed body, regardless of the optional Content-Length header.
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
      if (size > 4096) {
        await reader.cancel();
        return json({ error: 'Signup details are too large.' }, 413);
      }
      chunks.push(value);
    }

    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const parsed = tryParseInput(value => parseSignupSubmission(value, verification.mode === 'enabled'), body);
    if (!parsed.success) return json({ error: parsed.error.message === 'Invalid input.'
      ? 'Check your signup details and try again.' : parsed.error.message }, 400);

    const submission = parsed.data;
    if (submission.step === 'complete') {
      await completeVerifiedSignup(submission.account, submission.code);
      return json({ created: true }, 201);
    }

    const email = submission.step === 'request' ? submission.email : submission.account.email;
    if (protection.mode === 'protected') {
      await verifySignupChallenge(protection, submission.challengeToken);
      await enforceSignupLimit(protection, 'email', email);
    }

    if (submission.step === 'request' && verification.mode === 'enabled') {
      await requestSignupCode(verification, submission.email);
      return json({ accepted: true }, 202);
    }
    if (submission.step === 'register') {
      await registerAccount(submission.account);
      return json({ created: true }, 201);
    }
    throw new Error('Unexpected signup step.');
  } catch (error) {
    if (error instanceof RegistrationPaused) return json({ error: registrationPausedMessage }, 403);
    if (error instanceof SignupProtectionError) return json({ error: error.message }, error.status, error.retryAfter);
    if (error instanceof SignupCodeInvalid) return json({ error: 'Enter a valid, unexpired verification code.' }, 400);
    if (error instanceof SyntaxError) return json({ error: 'Invalid signup details.' }, 400);
    if (error instanceof RegistrationConflict) return json({ error: 'Unable to create this account. Try signing in or use another email.' }, 409);
    return json({ error: 'Signup could not be completed. Please try again.' }, 503);
  } finally {
    reader.releaseLock();
  }
}
