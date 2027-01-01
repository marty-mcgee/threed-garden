// Pure metadata validation. No credentials, storage or Design dependencies.
type PackageResult =
  | { status: 'ok', summary: unknown }
  | { status: 'missing' | 'timeout' | 'rate-limited' | 'unavailable' }

export type Citation = {
  packageId: string
  title: string
  issuer: string
  documentId?: string
  documentClass?: string
  rin?: string
  issuedOn: string
  retrievedAt: string
  sourceUrl: string
}

type Preview =
  | { status: 'preview', citation: Citation }
  | { status: 'unavailable', reason: Exclude<PackageResult['status'], 'ok'> | 'invalid' }

function validText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 500
    && !/[\u0000-\u001f]/.test(value)
}

export function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
}

// Restrict this experiment to Federal Register issue metadata. An issue date is not an effective date.
export function previewFederalRegisterIssue(
  packageId: string,
  result: PackageResult,
  retrievedAt: Date,
): Preview {
  return preview(packageId, result, retrievedAt)
}

export function previewFederalRegisterDocument(
  packageId: string,
  documentId: string,
  result: PackageResult,
  retrievedAt: Date,
): Preview {
  if (!/^\d{4}-\d{1,6}$/.test(documentId)) return {
    status: 'unavailable',
    reason: 'invalid',
  }
  return preview(packageId, result, retrievedAt, documentId)
}

function preview(
  packageId: string,
  result: PackageResult,
  retrievedAt: Date,
  documentId?: string,
): Preview {
  const invalid = {
    status: 'unavailable',
    reason: 'invalid',
  } as const
  if (!packageId.startsWith('FR-') || !validDate(packageId.slice(3)) || !Number.isFinite(retrievedAt.getTime())) return invalid
  if (result.status !== 'ok') return {
    status: 'unavailable',
    reason: result.status,
  }
  const data = result.summary
  if (!data || typeof data !== 'object' || Array.isArray(data)) return invalid
  const row = data as Record<string, unknown>
  const sourceUrl = 'https://www.govinfo.gov/app/details/' + packageId + (documentId ? '/' + documentId : '')
  if (row.packageId !== packageId || row.collectionCode !== 'FR' || row.detailsLink !== sourceUrl
    || row.dateIssued !== packageId.slice(3) || !validText(row.title)) return invalid
  let issuer = row.governmentAuthor1
  if (documentId) {
    if (row.granuleId !== documentId || !validText(row.granuleClass)
      || !Array.isArray(row.agencies) || row.agencies.length !== 1) return invalid
    issuer = row.agencies[0]?.name
  } else if (row.granuleId !== undefined) return invalid
  if (!validText(issuer)) return invalid
  return {
    status: 'preview',
    citation: {
      packageId,
      title: row.title.trim(),
      issuer: issuer.trim(),
      ...(documentId ? {
        documentId,
        documentClass: String(row.granuleClass),
        ...(typeof row.rin === 'string' && /^[0-9]{4}-[A-Z0-9]{4}$/.test(row.rin)
          ? { rin: row.rin } : {}),
      } : {}),
      issuedOn: packageId.slice(3),
      retrievedAt: retrievedAt.toISOString(),
      sourceUrl,
    },
  }
}
