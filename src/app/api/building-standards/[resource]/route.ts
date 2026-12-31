import { auth } from '@/libraries/auth'
import { db } from '@/libraries/db/client'
import { isResource } from '@/libraries/services/building-standards/catalog'
import { CatalogError, runCatalog } from '@/libraries/services/building-standards/service'

const reply = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'private, no-store' },
})
async function body(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) throw new CatalogError('Invalid origin.', 403)
  const reader = request.body?.getReader()
  if (!reader || request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new CatalogError('JSON required.')
  const decoder = new TextDecoder()
  let bytes = 0
  let result = ''
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    bytes += chunk.value.length
    if (bytes > 65536) {
      await reader.cancel()
      throw new CatalogError('Request too large.', 413)
    }
    result += decoder.decode(chunk.value, { stream: true })
  }
  return JSON.parse(result + decoder.decode())
}
type Context = { params: Promise<{ resource: string }> }
async function handle(request: Request, context: Context) {
  const actor = (await auth())?.user?.id
  if (!actor) return reply({ error: 'Sign in required.' }, 401)
  const { resource } = await context.params
  if (!isResource(resource)) return reply({ error: 'Unknown catalog.' }, 404)
  try {
    const query = new URL(request.url).searchParams
    const input = request.method === 'GET' ? {
      action: 'list',
      area: query.get('area') ?? '',
      query: query.get('query') ?? '',
      status: query.get('status') ?? '',
      sort: query.get('sort') ?? 'id',
      direction: query.get('direction') ?? 'asc',
      page: Number(query.get('page') ?? 1),
      size: Number(query.get('size') ?? 25),
    } : await body(request)
    return reply(await runCatalog(db, actor, resource, input))
  } catch (error) {
    if (error instanceof CatalogError) return reply({ error: error.message }, error.status)
    if (error instanceof SyntaxError) return reply({ error: 'Invalid JSON.' }, 400)
    const cause = error instanceof Error ? error.cause ?? error : error
    const code = (cause as { code?: string })?.code
    if (code === '23505') return reply({ error: 'This key or revision already exists.' }, 409)
    if (code === '23503') return reply({ error: 'Check related records and edition references.' }, 409)
    if (code === '23514' || code?.startsWith('22')) return reply({ error: 'Check field values, dates and parent relationships.' }, 400)
    return reply({ error: 'Catalog unavailable. Refresh and try again.' }, 503)
  }
}
export { handle as GET, handle as POST }
