import { readFile } from 'node:fs/promises'
import { notFound } from 'next/navigation'
import { auth } from '@/libraries/auth'
import { db } from '@/libraries/db/client'
import { buildingAuthorities } from '@/libraries/schema/building-standards'
import { authorize, CatalogError } from '@/libraries/services/building-standards/service'
import { compareAuthorities } from '@/libraries/services/building-standards/setup'
import { LearnMarkdown } from '@/components/learn/LearnMarkdown'
import IntroSetup from '@/components/admin/building-standards/IntroSetup'

async function loadDirectory(actor: string) {
  try {
    return await db.transaction(async tx => {
      await authorize(tx, actor)
      const saved = await tx.select().from(buildingAuthorities)
      return compareAuthorities(saved)
    })
  } catch (error) {
    if (error instanceof CatalogError) notFound()
    throw error
  }
}

export default async function SetupPage() {
  const actor = (await auth())?.user?.id
  if (!actor) notFound()
  const entries = await loadDirectory(actor)
  const guides = await Promise.all([
    'origins',
    'trust',
    'applicability',
  ].map(async topic => {
    const slug = 'building-standards-' + topic
    const path = 'docs/learn/building-standards/' + slug + '.md'
    const markdown = await readFile(process.cwd() + '/' + path, 'utf8').catch(() => '')
    const [title, ...body] = markdown.split(/\r?\n/)
    return <details key={slug} id={slug} className="min-w-0 rounded-md border bg-card px-3 open:pb-3">
      <summary className="cursor-pointer rounded-sm py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">{title.slice(2) || slug}</summary>
      {markdown ? <LearnMarkdown content={body.join('\n').replace(/\]\((building-standards-[a-z]+)\.md\)/g, '](#$1)')} />
        : <p className="break-all text-xs">Preview unavailable. See {path} in the repository.</p>}
    </details>
  }))
  return <IntroSetup entries={entries}>{guides}</IntroSetup>
}
