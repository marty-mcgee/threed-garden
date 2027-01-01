import { eq, sql } from 'drizzle-orm'
import type { db, Transaction } from '@/libraries/db/client'
import { User } from '@/libraries/schema/auth'
import { isActiveSuperAdmin } from '@/libraries/config/user-roles'
import { catalog, resources, rights, relationshipTypes, areas, directory, transitions, type Resource, type Field, type Row } from './catalog'

export class CatalogError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
  }
}
function check(ok: unknown, message = 'Invalid catalog request.', status = 400): asserts ok {
  if (!ok) throw new CatalogError(message, status)
}
function object(value: unknown): asserts value is Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value))
}
function integer(value: unknown): number {
  check(typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647)
  return value
}
function clean(field: Field, value: unknown) {
  if (field.optional && (value === null || value === '')) return null
  if (field.type === 'number') return integer(value)
  check(typeof value === 'string')
  const text = value.trim()
  check(text && text.length <= (field.type === 'textarea' ? 5000 : 2048) && !text.includes('\0'), 'Check ' + field.key)
  if (field.type === 'rights') check(rights.includes(text))
  if (field.type === 'relationship') check(relationshipTypes.includes(text), 'Select a relationship type.')
  if (field.type === 'url') {
    check(/^https:\/\//i.test(text) && URL.canParse(text) && !new URL(text).username && !new URL(text).password, 'Enter an HTTPS source URL without credentials.')
  }
  if (field.type === 'date') check(/^\d{4}-\d\d-\d\d$/.test(text) && Number.isFinite(Date.parse(text)) && new Date(text).toISOString().startsWith(text), 'Invalid date.')
  return text
}
const ident = sql.identifier
const table = (resource: Resource) => sql`public.${ident(catalog[resource].table)}`
const stamp = sql`t.xmin::text`
export async function authorize(tx: Transaction, userId: string) {
  const [actor] = await tx.select({
    role: User.role,
    isActive: User.isActive,
    isDeleted: User.isDeleted,
    emailVerified: User.emailVerified,
  }).from(User).where(eq(User.id, userId)).limit(1).for('share')
  check(isActiveSuperAdmin(actor), 'Super Admin access required.', 403)
}

async function unreferenced(tx: Transaction, resource: Resource, id: number) {
  for (const child of resources) {
    for (const field of catalog[child].fields) {
      if (field.reference !== resource) continue
      const revisioned = catalog[child].fields.some(f => f.key === 'revision')
      const active = revisioned && (resource === 'editions' || resource === 'provisions') ? sql`AND review_status IN ('published','reviewed')` : sql``
      const result = await tx.execute(sql`SELECT id FROM ${table(child)} WHERE ${ident(field.key)}=${id} ${active} LIMIT 1 FOR SHARE`)
      check(!result.rows.length, 'Resolve dependent ' + child + ' first.', 409)
    }
  }
}
async function transition(tx: Transaction, resource: Resource, row: Row, action: string, actor: string) {
  const next = transitions[row.review_status ?? '']?.[action]
  check(typeof next === 'string', 'Invalid review transition.', 409)
  let audit = sql``
  if (next === 'draft') audit = sql`, reviewer_id=NULL, reviewed_at=NULL, verified_on=NULL`
  if (next === 'reviewed' || next === 'published') {
    if (resource === 'editions') check(row.rights_status !== 'unknown', 'Resolve source rights first.')
    if (resource === 'relationships') {
      const published = await tx.execute(sql`SELECT id FROM building_standard_editions
        WHERE id IN (${row.source_edition_id}, ${row.target_edition_id})
        AND review_status='published' ORDER BY id FOR SHARE`)
      check(published.rows.length === 2, 'Publish both Editions before reviewing this relationship.', 409)
    }
    if (row.edition_id) {
      const edition = await tx.execute(sql`SELECT rights_status FROM building_standard_editions WHERE id=${row.edition_id} AND review_status='published' FOR SHARE`)
      check(edition.rows.length, 'Publish the edition first.', 409)
      check(!row.summary || edition.rows[0].rights_status !== 'link_only', 'Link-only editions cannot include provision summaries.')
    }
    if (row.provision_id) {
      const provision = await tx.execute(sql`SELECT id FROM building_standard_provisions WHERE id=${row.provision_id} AND review_status='published' FOR SHARE`)
      check(provision.rows.length, 'Publish the provision first.', 409)
    }
    if (next === 'reviewed') audit = sql`, reviewer_id=${actor}, reviewed_at=now(), verified_on=current_date`
    else check(row.reviewer_id, 'Reopen and review again.', 409)
  }
  if (row.review_status === 'published') await unreferenced(tx, resource, row.id)
  await tx.execute(sql`UPDATE ${table(resource)} SET review_status=${next}${audit} WHERE id=${row.id}`)
}

export async function runCatalog(database: typeof db, actor: string, resource: Resource, request: unknown) {
  return database.transaction(async tx => {
    await authorize(tx, actor)
    object(request)
    const { action, values, targets } = request
    check(typeof action === 'string')
    const { fields } = catalog[resource]
    const from = table(resource)
    if (action === 'list') {
      const { page = 1, size = 25, query = '', sort = 'id', direction = 'asc', status = '' } = request
      check(integer(page) <= 1000000 && [25,50,100,200].includes(integer(size)))
      check(typeof query === 'string' && query.length <= 200 && typeof status === 'string' && status.length <= 20)
      check(typeof sort === 'string' && (sort === 'id' || fields.some(field => field.key === sort)))
      check(direction === 'asc' || direction === 'desc')
      const area = request.area ?? ''
      check(typeof area === 'string' && (!area || (resource === 'authorities' && areas.includes(area))), 'Unknown authority area.')
      const members = directory.filter(item => item.area === area || item.area.startsWith(area + '/'))
      const scope = area ? sql`AND t.authority_key IN (${sql.join(members.map(item => sql`${item.key}`), sql`,`)})` : sql``
      const search = sql.join(fields.map(f => sql`t.${ident(f.key)}::text`), sql`, `)
      const filter = sql`WHERE strpos(lower(concat_ws(' ',t.id::text,${search})),lower(${query})) > 0 ${scope}
        AND (${status}::text='' OR to_jsonb(t)->>'review_status'=${status})`
      const result = await tx.execute(sql`WITH matches AS (SELECT t.*, ${stamp} AS stamp FROM ${from} t ${filter})
        SELECT count(*)::int AS total, (SELECT coalesce(jsonb_agg(to_jsonb(r)-'reviewer_id'),'[]') FROM
          (SELECT * FROM matches ORDER BY ${ident(sort)} ${direction === 'asc' ? sql`ASC` : sql`DESC`}, id LIMIT ${size} OFFSET ${(Number(page)-1)*Number(size)}) r) AS records FROM matches`)
      const resultPage = result.rows[0]
      if (resource !== 'authorities') return resultPage
      return {
        ...resultPage,
        areas,
        records: (resultPage.records as Row[]).map(row => {
          const entry = directory.find(item => item.key === row.authority_key)
          return {
            ...row,
            area: entry?.area ?? null,
            topic: entry?.topic ?? null,
          }
        }),
      }
    }
    check(Object.keys(request).every(key => ['action','targets','values'].includes(key)))
    const editing = ['create','update','bulk'].includes(action)
    const keys: string[] = []
    const params: ReturnType<typeof sql>[] = []
    if (editing) {
      object(values)
      for (const key of Object.keys(values)) {
        const field = fields.find(f => f.key === key)
        check(field && (action !== 'bulk' || field.bulk))
        keys.push(key)
        params.push(sql`${clean(field, values[key])}`)
      }
      check(keys.length && (action === 'bulk' || fields.every(f => f.optional || keys.includes(f.key))))
      if (resource === 'relationships' && action !== 'bulk') {
        check(values.source_edition_id !== values.target_edition_id, 'Choose two different Editions.')
      }
    } else check(values === undefined)
    if (action === 'create') {
      check(targets === undefined)
      await tx.execute(sql`INSERT INTO ${from} (${sql.join(keys.map(k => ident(k)), sql`,`)}) VALUES (${sql.join(params, sql`,`)})`)
      return { ok: true }
    }
    check(Array.isArray(targets) && targets.length > 0 && targets.length <= (action === 'bulk' ? 200 : 1))
    const expected = new Map(targets.map(item => {
      object(item)
      return [integer(item.id), item.stamp] as const
    }))
    const ids = sql.join([...expected.keys()].map(id => sql`${id}`), sql`,`)
    const locked = await tx.execute(sql`SELECT t.*, ${stamp} AS stamp FROM ${from} t WHERE id IN (${ids}) ORDER BY id FOR UPDATE`)
    check(locked.rows.length === targets.length && locked.rows.every(r => expected.get(Number(r.id)) === r.stamp), 'Records changed. Refresh before retrying.', 409)
    for (const record of locked.rows) {
      const row = record as Row
      if (!editing && action !== 'delete') {
        await transition(tx, resource, row, action, actor)
        continue
      }
      check(!row.review_status || row.review_status === 'draft', 'Only drafts can change.', 409)
      if (!row.review_status && action !== 'delete') await unreferenced(tx, resource, row.id)
      if (action === 'delete') await tx.execute(sql`DELETE FROM ${from} WHERE id=${row.id}`)
      else {
        const assignments = keys.map((key,i) => sql`${ident(key)}=${params[i]}`)
        await tx.execute(sql`UPDATE ${from} SET ${sql.join(assignments, sql`,`)} WHERE id=${row.id}`)
      }
    }
    return { ok: true }
  })
}
