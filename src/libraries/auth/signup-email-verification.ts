import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte, sql } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { db } from '@/libraries/db/client';
import { User, UserVerifications } from '@/libraries/schema/auth';
import { insertCredentialsAccount } from './register';
import { assertRegistrationEnabled } from './registration-policy';
import type { SignupInput } from './signup-contract';

const codeLifetimeMinutes = 15;
const verificationIdentifier = (email: string) => `public-signup:${email}`;
const digestCode = (code: string) => createHash('sha256').update(code).digest('hex');

type SignupMailConfig = { mode: 'enabled'; apiKey: string; sender: string };
type SignupEmailVerification = SignupMailConfig | { mode: 'disabled' | 'unavailable' };

export class SignupCodeInvalid extends Error {}

export function getSignupEmailVerification(): SignupEmailVerification {
  const setting = process.env.THREED_SIGNUP_REQUIRE_EMAIL_VERIFICATION?.trim();
  if (!setting || setting === '0') return { mode: 'disabled' };
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const sender = process.env.THREED_SIGNUP_FROM_EMAIL?.trim();
  if (setting !== '1' || !apiKey || !sender) return { mode: 'unavailable' };
  return { mode: 'enabled', apiKey, sender };
}

function validCode(email: string, code: string, at: Date) {
  return and(
    eq(UserVerifications.identifier, verificationIdentifier(email)),
    eq(UserVerifications.token, digestCode(code)),
    gt(UserVerifications.expires, at),
  );
}

export async function requestSignupCode(config: SignupMailConfig, email: string) {
  assertRegistrationEnabled();
  const [existing] = await db.select({ id: User.id }).from(User).where(sql`lower(${User.email}) = ${email}`).limit(1);
  // Soft-deleted rows still reserve an email. The route uses the same acknowledgement for new and existing addresses.
  if (existing) return;

  const code = randomBytes(9).toString('base64url');
  const identifier = verificationIdentifier(email);
  const now = new Date();
  await db.transaction(async tx => {
    await tx.delete(UserVerifications).where(and(
      eq(UserVerifications.identifier, identifier),
      lte(UserVerifications.expires, now),
    ));
    await tx.insert(UserVerifications).values({
      identifier,
      token: digestCode(code),
      expires: new Date(now.getTime() + codeLifetimeMinutes * 60_000),
    });
  });

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.sender,
      to: [email],
      subject: 'Your ThreeD Garden verification code',
      text: `Enter this code on the ThreeD Garden signup page: ${code}\n\nThe code expires in ${codeLifetimeMinutes} minutes. If you did not request it, you can ignore this email.`,
    }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Signup email delivery is unavailable.');
}

export async function completeVerifiedSignup(input: SignupInput, code: string) {
  assertRegistrationEnabled();
  const [candidate] = await db.select({ id: UserVerifications.id }).from(UserVerifications)
    .where(validCode(input.email, code, new Date())).limit(1);
  if (!candidate) throw new SignupCodeInvalid();

  const password = await bcrypt.hash(input.password, 12);
  return db.transaction(async tx => {
    const verifiedAt = new Date();
    const [claimed] = await tx.delete(UserVerifications)
      .where(validCode(input.email, code, verifiedAt)).returning({ id: UserVerifications.id });
    if (!claimed) throw new SignupCodeInvalid();
    return insertCredentialsAccount(tx, input, password, verifiedAt);
  });
}
