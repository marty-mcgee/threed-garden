import 'server-only'
import { auth } from '@/libraries/auth'
import { db } from '@/libraries/db/client'
import { authorize, CatalogError } from '@/libraries/services/building-standards/service'

export async function canExplore() {
  const actor = (await auth())?.user?.id
  if (!actor) return false
  try {
    await db.transaction(tx => authorize(tx, actor))
    return true
  } catch (error) {
    if (error instanceof CatalogError) return false
    throw error
  }
}
