import { auth } from '@/libraries/auth';
import { readProjectSupportView, supportProjectId } from '@/libraries/services/project/support-view';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const actor = (await auth())?.user?.id;
  if (!actor) return new Response(null, { status: 401, headers });

  const { searchParams } = new URL(request.url);
  const projectId = supportProjectId(searchParams.get('projectId'));
  const sessionId = searchParams.get('session');
  const active = projectId && sessionId && await readProjectSupportView(actor, sessionId, projectId);
  return new Response(null, { status: active ? 204 : 404, headers });
}
