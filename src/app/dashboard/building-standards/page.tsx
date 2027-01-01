import { redirect } from 'next/navigation'
import { auth } from '@/libraries/auth'
import { db } from '@/libraries/db/client'
import { advisorSources } from '@/libraries/services/building-standards/library'
import Advisor from './Advisor'

export default async function BuildingStandardsPage() {
  if (!(await auth())?.user?.id) redirect('/auth/sign-in')
  return <Advisor sources={await advisorSources(db)} />
}
