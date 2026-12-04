import { InputValidationError } from '@/libraries/utils/input-validation';
import { databaseFailure } from './database-failure';
import { LearnError } from './input';

export const learnResponse = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
export const learnUnauthorized = () => learnResponse({ success: false, error: 'Sign in required.' }, 401);

function schemaPrerequisite(failure: NonNullable<ReturnType<typeof databaseFailure>>) {
  const message = typeof failure.message === 'string' ? failure.message : '';
  if (failure.code === '42P01') {
    if (/^relation "(?:public\.)?learn_guide_category_assignments" does not exist$/.test(message)) return 'learn-guide-category-assignments.sql';
    if (/^relation "(?:public\.)?learn_categories" does not exist$/.test(message)) return 'learn-categories.sql';
    if (/^relation "(?:public\.)?learn_guides" does not exist$/.test(message)) return 'learn-guides.sql';
  }
  if (failure.code === '42703') {
    if (/^column "(?:user_id|is_public)" of relation "learn_guides" does not exist$/.test(message) ||
        /^column "?learn_guides"?\."?(?:user_id|is_public)"? does not exist$/.test(message)) {
      return message.includes('user_id') ? 'learn-guides-owner.sql' : 'learn-guides-is-public.sql';
    }
  }
}

export function learnFailure(error: unknown, record: 'guide' | 'Category' = 'guide', editorial = false) {
  if (error instanceof LearnError) {
    return learnResponse({ success: false, error: error.message, ...(error.code ? { code: error.code } : {}) }, error.status);
  }
  if (error instanceof InputValidationError || error instanceof SyntaxError) return learnResponse({ success: false, error: `Invalid Learn ${record} request.` }, 400);
  const failure = databaseFailure(error);
  const slugConstraint = record === 'guide' ? 'learn_guides_slug_unique' : 'learn_categories_slug_unique';
  if (failure?.code === '23505' && failure.constraint === slugConstraint) {
    return learnResponse({ success: false, error: `A Learn ${record} already uses this slug.`, code: 'LEARN_SLUG_CONFLICT' }, 409);
  }
  const records = record === 'Category' ? 'Categories' : 'guides';
  if (editorial && (failure?.code === '42P01' || failure?.code === '42703')) {
    const prerequisite = schemaPrerequisite(failure);
    const error = prerequisite
      ? `Learn ${records} require the ${prerequisite} schema prerequisite on this database.`
      : `The database schema required by Learn ${records} is incomplete. Check the approved Learn schema for this environment.`;
    return learnResponse({ success: false, error, code: 'LEARN_SCHEMA_INCOMPLETE' }, 503);
  }
  return learnResponse({ success: false, error: `Learn ${records} are temporarily unavailable. Please retry.`, code: 'LEARN_UNAVAILABLE' }, 503);
}

export function requireLearnOrigin(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) throw new LearnError(403, 'Invalid request origin.');
}
export async function readLearnBody(request: Request): Promise<unknown> {
  requireLearnOrigin(request);
  const reader = request.body?.getReader();
  if (!reader) throw new LearnError(400, 'A JSON request body is required.');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1_048_576) { await reader.cancel(); throw new LearnError(413, 'Learn request is too large.'); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } finally { reader.releaseLock(); }
}
