import { notFound } from 'next/navigation'
import { auth } from '@/libraries/auth'
import { db } from '@/libraries/db/client'
import { authorize, CatalogError } from '@/libraries/services/building-standards/service'
import type { Resource } from '@/libraries/services/building-standards/catalog'
import CatalogWorkspace from '@/components/admin/building-standards/CatalogWorkspace'

export default async function CatalogPage({ resource }: { resource: Resource }) {
  const actor = (await auth())?.user?.id
  if (!actor) notFound()
  try {
    await db.transaction(tx => authorize(tx, actor))
  } catch (error) {
    if (error instanceof CatalogError) notFound()
    throw error
  }
  return <CatalogWorkspace key={resource} resource={resource} />
}
