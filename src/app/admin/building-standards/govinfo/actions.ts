'use server'

import { readFederalRegisterMetadata, searchFederalRegister } from '@/libraries/services/building-standards/govinfo-server'
import { auth } from '@/libraries/auth'
import { db } from '@/libraries/db/client'
import { CatalogError } from '@/libraries/services/building-standards/service'
import { saveFederalRule } from '@/libraries/services/building-standards/govinfo-import'
import type { RuleReview } from '@/libraries/services/building-standards/govinfo-review'
import { canExplore } from './access'

export async function explore(input:
  | { action: 'search', phrase: string, cursor: string }
  | { action: 'preview', date: string, id: string }
) {
  if (!await canExplore()) return { status: 'denied' } as const
  const key = process.env.GOVINFO_API_KEY?.trim() || 'DEMO_KEY'
  if (input?.action === 'search') return searchFederalRegister(input.phrase, input.cursor, key)
  if (input?.action === 'preview' && typeof input.id === 'string' && typeof input.date === 'string') {
    return readFederalRegisterMetadata(input.date, input.id, key)
  }
  return { status: 'denied' } as const
}

export async function importRule(input: RuleReview) {
  const actor = (await auth())?.user?.id
  if (!actor) return { error: 'Sign in as a Super Admin.' } as const
  try {
    return await saveFederalRule(db, actor, input, (date, id) =>
      readFederalRegisterMetadata(date, id, process.env.GOVINFO_API_KEY?.trim() || 'DEMO_KEY'))
  } catch (error) {
    return {
      error: error instanceof CatalogError ? error.message : 'Import could not be confirmed. Check Editions before retrying.',
    }
  }
}
