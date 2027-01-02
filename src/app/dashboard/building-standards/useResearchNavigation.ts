'use client'

import { useEffect, useState } from 'react'
import type { ModuleAccess } from '@/libraries/services/billing/module-access'
import { researchNavigation } from './actions'

export const researchHistoryUrl = '/dashboard/account#research-history'

// Both callers are keyed by signed-in user, and Scene also by Project.
export function useResearchNavigation(enabled: boolean, projectId?: number) {
  const [access, setAccess] = useState<ModuleAccess>('none')
  useEffect(() => {
    if (!enabled) {
      setAccess('none')
      return
    }
    let revision = 0
    const refresh = async () => {
      const request = ++revision
      const next = await researchNavigation(projectId).catch(() => 'none' as const)
      if (request === revision) setAccess(next)
    }
    void refresh()
    window.addEventListener('focus', refresh)
    return () => {
      revision++
      window.removeEventListener('focus', refresh)
    }
  }, [enabled, projectId])
  return enabled ? access : 'none'
}
