import { InputValidationError, readEmail, readObject, readStrictObject, readString } from '@/libraries/utils/input-validation';

export const signupChallengeAction = 'signup';

export interface SignupInput {
  name: string;
  email: string;
  password: string;
}

export function parseSignupInput(value: unknown): SignupInput {
  const input = readStrictObject(value, [
    'name',
    'email',
    'password',
  ]);
  const password = readString(input.password, 8);
  if (new TextEncoder().encode(password).length > 72) {
    throw new InputValidationError('Password must be at most 72 UTF-8 bytes.');
  }
  return {
    name: readString(input.name, 1, 100, true),
    email: normalizeSignupEmail(input.email),
    password,
  };
}

export function parsePublicSignupInput(value: unknown) {
  const { name, email, password, challengeToken } = readStrictObject(value, ['name', 'email', 'password', 'challengeToken']);
  return {
    account: parseSignupInput({ name, email, password }),
    challengeToken: challengeToken === undefined ? undefined : readString(challengeToken, 1, 2048),
  };
}

function normalizeSignupEmail(value: unknown) {
  return readEmail(readString(value).trim()).toLowerCase();
}

export function parseSignupSubmission(value: unknown, requiresVerification: boolean) {
  if (!requiresVerification) return { step: 'register' as const, ...parsePublicSignupInput(value) };

  const { step } = readObject(value);
  if (step === 'request') {
    const { email, challengeToken } = readStrictObject(value, ['step', 'email', 'challengeToken']);
    return {
      step: 'request' as const,
      email: normalizeSignupEmail(email),
      challengeToken: challengeToken === undefined ? undefined : readString(challengeToken, 1, 2048),
    };
  }
  if (step === 'complete') {
    const { name, email, password, code } = readStrictObject(value, ['step', 'name', 'email', 'password', 'code']);
    const cleanedCode = readString(code, 12, 12, true);
    if (!/^[A-Za-z0-9_-]{12}$/.test(cleanedCode)) throw new InputValidationError('Enter the verification code from your email.');
    return { step: 'complete' as const, code: cleanedCode, account: parseSignupInput({ name, email, password }) };
  }
  throw new InputValidationError('Start signup by requesting an email verification code.');
}
