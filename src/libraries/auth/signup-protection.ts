import 'server-only';
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { signupChallengeAction } from './signup-contract';

type SignupProtection =
  | { mode: 'unavailable' | 'local' }
  | { mode: 'protected'; siteKey: string; secret: string; hostname: string; redisUrl: string; redisToken: string };

type ProtectedSignup = Extract<SignupProtection, { mode: 'protected' }>;

export const signupUnavailableMessage = 'Public signup is temporarily unavailable. Please try again later.';

export class SignupProtectionError extends Error {
  constructor(message: string, readonly status: 403 | 429 | 503, readonly retryAfter?: number) {
    super(message);
  }
}

export function getSignupProtection(): SignupProtection {
  const siteKey = process.env.TURNSTILE_SITE_KEY?.trim();
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const hostname = process.env.TURNSTILE_HOSTNAME?.trim().toLowerCase();
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (siteKey && secret && hostname && redisUrl && redisToken) {
    const endpoint = URL.parse(redisUrl);
    if (endpoint?.protocol === 'https:' && endpoint.href === endpoint.origin + '/') {
      return { mode: 'protected', siteKey, secret, hostname, redisUrl: endpoint.origin, redisToken };
    }
  }
  if (![siteKey, secret, hostname, redisUrl, redisToken].some(Boolean)
    && process.env.NODE_ENV === 'development' && !process.env.VERCEL
    && process.env.THREED_SIGNUP_ALLOW_UNPROTECTED_LOCAL === '1') {
    return { mode: 'local' };
  }
  return { mode: 'unavailable' };
}

export function isLocalSignup(url: URL) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

export function signupClientIp(headers: Headers) {
  // Trust a platform-supplied address only on Vercel. Unknown peers share one bucket.
  const address = process.env.VERCEL === '1' ? headers.get('x-vercel-forwarded-for')?.trim() : undefined;
  if (address && !address.includes('%') && isIP(address)) {
    return isIP(address) === 6 ? new URL(`http://[${address}]`).hostname : address;
  }
  return 'unattributed';
}

const fixedWindow = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
  end
  if count <= tonumber(ARGV[2]) then return 0 end
  return math.max(1, redis.call('TTL', KEYS[1]))
`;

async function redisCommand(config: ProtectedSignup, command: string[]) {
  const response = await fetch(config.redisUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.redisToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error('Signup rate limiting is unavailable.');
  const data = await response.json();
  if (!data || data.error || !Object.hasOwn(data, 'result')) throw new Error('Invalid signup limiter response.');
  return data.result as unknown;
}

function counterKey(config: ProtectedSignup, purpose: 'ip' | 'email' | 'challenge', value: string) {
  const id = createHmac('sha256', config.secret).update(`${config.hostname}:${purpose}:${value}`).digest('hex');
  return `threed:signup:${purpose}:${id}`;
}

export async function enforceSignupLimit(config: ProtectedSignup, scope: 'ip' | 'email', value: string) {
  const [seconds, maximum] = scope === 'ip' ? [600, 20] : [3600, 5];
  const result = await redisCommand(config, ['EVAL', fixedWindow, '1', counterKey(config, scope, value), String(seconds), String(maximum)]);
  if (typeof result !== 'number' || !Number.isInteger(result) || result < 0 || result > seconds) {
    throw new Error('Invalid signup limiter response.');
  }
  if (result > 0) throw new SignupProtectionError('Too many signup attempts. Please wait and try again.', 429, result);
}

export async function verifySignupChallenge(config: ProtectedSignup, token?: string) {
  const challengeError = () => new SignupProtectionError('Complete the security check and try again.', 403);
  if (!token) throw challengeError();
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: config.secret, response: token }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error('Signup verification is unavailable.');
  const result = await response.json();
  if (typeof result?.success !== 'boolean') throw new Error('Invalid signup verification response.');
  if (!result.success || result.hostname !== config.hostname || result.action !== signupChallengeAction) throw challengeError();

  // Siteverify redemption can take time to converge. Claim an accepted token once across App instances.
  const claim = await redisCommand(config, ['SET', counterKey(config, 'challenge', token), '1', 'EX', '300', 'NX']);
  if (claim === null) throw challengeError();
  if (claim !== 'OK') throw new Error('Invalid signup verification claim.');
}
