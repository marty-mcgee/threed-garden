import { auth } from '@/libraries/auth';
import { isPlaywrightDemo, isPlaywrightLoopback } from '@/libraries/services/multimedia/playwright-capture-contract';
import { readPlaywrightCapture, startPlaywrightCapture } from '@/libraries/services/multimedia/playwright-capture';

export const runtime = 'nodejs';

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function handle(request: Request, record: boolean) {
  const url = new URL(request.url);
  const demo = url.searchParams.get('demo');
  if (process.env.NODE_ENV !== 'development' || url.protocol !== 'http:' || !isPlaywrightLoopback(url.hostname) || !isPlaywrightDemo(demo)) {
    return reply({ error: 'Playwright demo unavailable.' }, 404);
  }
  if (record && request.headers.get('origin') !== url.origin) {
    return reply({ error: 'Invalid request origin.' }, 403);
  }

  const user = (await auth())?.user;
  if (!user?.id) return reply({ error: 'Sign in to record a Playwright demo.' }, 401);
  if (user.role !== 'super_admin') return reply({ error: 'A Super Admin account is required.' }, 403);

  if (record && !startPlaywrightCapture(user.id, demo, url.origin)) {
    return reply({ error: 'Another Playwright recording is running.' }, 409);
  }
  return reply(readPlaywrightCapture(user.id, demo), record ? 202 : 200);
}

export function GET(request: Request) {
  return handle(request, false);
}

export function POST(request: Request) {
  return handle(request, true);
}
