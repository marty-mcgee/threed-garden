import { notFound, redirect } from 'next/navigation'
import { auth } from '@/libraries/auth'
import { canUseAdvisor } from '@/libraries/services/building-standards/instance-access'
import { db } from '@/libraries/db/client'
import { advisorSources } from '@/libraries/services/building-standards/library'
import { myResearch } from '@/libraries/services/building-standards/sessions'
import { ProjectResearch } from './ProjectResearch'

export default async function ProjectResearchPage({ params }: { params: Promise<{ projectId: string }> }) {
  const actor = (await auth())?.user?.id
  if (!actor) redirect('/auth/sign-in')
  if (!await canUseAdvisor(actor, 'refreshSources')) redirect('/dashboard/account#research-history')
  const { projectId } = await params
  if (!/^[1-9]\d{0,9}$/.test(projectId) || Number(projectId) > 2147483647) notFound()
  const library = await myResearch(db, actor, Number(projectId))
  const project = library.projects.find(item => item.id === Number(projectId))
  if (!project) notFound()
  const sources = library.sessions.length ? await advisorSources(db) : []
  return <ProjectResearch project={project} sessions={library.sessions} sources={sources} />
}
