import { redirect } from 'next/navigation'
import { auth } from '@/libraries/auth'
import { canUseAdvisor } from '@/libraries/services/building-standards/instance-access'
import { db } from '@/libraries/db/client'
import { advisorSources } from '@/libraries/services/building-standards/library'
import Advisor from './Advisor'

export default async function BuildingStandardsPage() {
  const actor = (await auth())?.user?.id
  if (!actor) redirect('/auth/sign-in')
  if (!await canUseAdvisor(actor, 'refreshSources')) redirect('/dashboard/account#research-history')
  return <Advisor sources={await advisorSources(db)} />
}
