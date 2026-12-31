import 'server-only'
import { previewFederalRegisterDocument, previewFederalRegisterIssue, validDate } from './govinfo-preview'

// Explicit operator lookup only. Never forward API responses, error bodies or request URLs.
export async function readFederalRegisterMetadata(
  date: string,
  documentId: string | undefined,
  key: string,
  request: typeof fetch = fetch,
) {
  const packageId = 'FR-' + date
  if (!validDate(date) || (documentId !== undefined && !/^\d{4}-\d{1,6}$/.test(documentId))) return unavailable('invalid')
  if (!key.trim()) return unavailable('unavailable')
  const path = documentId ? '/granules/' + documentId : ''
  const result = await readJson('/packages/' + packageId + path + '/summary', key, request)
  if (result.status === 'unavailable') return result
  return documentId
    ? previewFederalRegisterDocument(packageId, documentId, result, new Date())
    : previewFederalRegisterIssue(packageId, result, new Date())
}

function unavailable(reason: 'invalid' | 'missing' | 'timeout' | 'rate-limited' | 'unavailable') {
  return {
    status: 'unavailable' as const,
    reason,
  }
}

async function readJson(path: string, key: string, request: typeof fetch, body?: string) {
  const signal = AbortSignal.timeout(10000)
  try {
    const response = await request('https://api.govinfo.gov' + path, {
      method: body ? 'POST' : 'GET',
      body,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        'X-Api-Key': key,
      },
      cache: 'no-store',
      redirect: 'error',
      signal,
    })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 429) return unavailable('rate-limited')
      if (response.status === 404) return unavailable('missing')
      return unavailable('unavailable')
    }
    const reader = response.body?.getReader()
    if (!reader) return unavailable('invalid')
    const decoder = new TextDecoder()
    let size = 0
    let text = ''
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > 524288) {
        await reader.cancel()
        return unavailable('invalid')
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    const result = {
      status: 'ok' as const,
      summary: JSON.parse(text + decoder.decode()) as unknown,
    }
    return result
  } catch (error) {
    if (signal.aborted) return unavailable('timeout')
    return unavailable(error instanceof SyntaxError ? 'invalid' : 'unavailable')
  }
}

export async function searchFederalRegister(
  phrase: string,
  cursor: string,
  key: string,
  request: typeof fetch = fetch,
) {
  if (typeof phrase !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} .,'&/-]{1,99}$/u.test(phrase.trim())
    || typeof cursor !== 'string' || !/^(?:\*|[a-zA-Z0-9_+/=-]{1,2048})$/.test(cursor)) return unavailable('invalid')
  if (!key.trim()) return unavailable('unavailable')
  const result = await readJson('/search', key, request, JSON.stringify({
    query: 'collection:(FR) AND "' + phrase.trim() + '"',
    pageSize: 10,
    offsetMark: cursor,
    sorts: [
      {
        field: 'publishdate',
        sortOrder: 'DESC',
      },
    ],
  }))
  if (result.status !== 'ok') return result
  const data = result.summary as Record<string, unknown> | null
  if (!data || !Array.isArray(data.results) || data.results.length > 10 ||
      typeof data.count !== 'number' || !Number.isSafeInteger(data.count) || data.count < data.results.length) return unavailable('invalid')
  const entries: { title: string, date: string, id: string }[] = []
  for (const row of data.results) {
    if (row?.collectionCode !== 'FR' || !validDate(row.dateIssued) || row.packageId !== 'FR-' + row.dateIssued
      || typeof row.granuleId !== 'string' || !/^\d{4}-\d{1,6}$/.test(row.granuleId)
      || typeof row.title !== 'string' || !row.title.trim() || row.title.length > 500) continue
    entries.push({
      title: row.title.trim(),
      date: row.dateIssued,
      id: row.granuleId,
    })
  }
  const next = data.offsetMark
  return {
    status: 'results' as const,
    total: data.count,
    entries,
    omitted: data.results.length - entries.length,
    next: typeof next === 'string' && /^[a-zA-Z0-9_+/=-]{1,2048}$/.test(next) &&
      next !== cursor && data.results.length === 10 ? next : null,
  }
}
