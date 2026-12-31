import { notFound } from 'next/navigation'
import GovInfoExplorer from '@/components/admin/building-standards/GovInfoExplorer'
import { canExplore } from './access'

export default async function GovInfoPage() {
  if (!await canExplore()) notFound()
  return <GovInfoExplorer demo={!process.env.GOVINFO_API_KEY?.trim()} />
}
