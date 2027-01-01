import type { PublishedReferences } from './library'

type Source = {
  id: number | null
  name: string
  key: string
  url: string
  editions: PublishedReferences | null
}

type ResearchStep = {
  key: string
  authorityId?: number
  relationshipId?: number
  changeLabel?: string
  revision?: number
  title: string
  question: string
  hint: string
  links: {
    label: string
    url: string
  }[]
}

const localQuestions: Record<string, string> = {
  California: 'Which office reviews this site, and which local amendments affect the relevant parts of Title 24?',
  Oregon: 'Which office reviews this site, and which specialty code and phase-in rules should I check?',
  Arizona: 'Is the site inside a city or town, or in an unincorporated area? Which local ordinance and amendments cover the work?',
}

export function researchSteps(
  state: string | undefined,
  month: string | undefined,
  offices: Source[],
  federal: { question: string, source?: Source }[],
) {
  const link = (source: Source) => ({
    label: source.name,
    url: source.id ? '/dashboard/building-standards?source=' + source.id : source.url,
  })
  const steps: ResearchStep[] = [{
    key: 'jurisdiction:' + (state || 'undecided'),
    title: state || 'Identify the jurisdiction',
    question: localQuestions[state ?? ''] ?? 'Which state and city or county will review this location?',
    hint: 'Ask the permit office for the adoption document and the local amendments. Keep this open if the location is undecided.',
    links: offices.map(link),
  }]
  const seen = new Set<number>()
  for (const { source, question } of [
    ...offices.map(source => ({
      source,
      question: 'Which edition and transition dates should I check' + (month ? ' for ' + month : '') + '?',
    })),
    ...federal,
  ]) {
    const editions = source?.editions
    steps.push({
      key: source?.id ? 'authority:' + source.id : 'directory:' + source?.key,
      authorityId: source?.id ?? undefined,
      title: source?.name ?? 'Federal scope',
      question,
      hint: !editions ? 'Catalog unavailable. Ask the office for an official citation.'
        : !editions.length ? 'No published Editions listed. Ask the issuer for the current text and any changes.'
          : 'Compare the scope and dates in the original documents. Check for subsequent changes even if none are listed.',
      links: [
        ...(source ? [link(source)] : []),
        ...(editions ?? []).map(edition => ({
          label: edition.title + ' · ' + edition.label,
          url: edition.url,
        })),
      ],
    })
    for (const edition of editions ?? []) {
      for (const change of edition.history ?? []) {
        if (seen.has(change.id)) continue
        seen.add(change.id)
        steps.push({
          key: 'relationship:' + change.id,
          relationshipId: change.id,
          changeLabel: `${change.sourceLabel} ${change.type} ${change.targetLabel}`,
          revision: change.revision,
          title: 'Check a published change',
          question: `${change.sourceLabel} ${change.type} ${change.targetLabel}. Which sections and dates affect my proposed work?`,
          hint: (change.effectiveOn ? 'Recorded effective date ' + change.effectiveOn + '. ' : 'Effective date missing. ')
            + (month ? 'Compare with your planned month ' + month + '. ' : '')
            + 'Check the cited passage and any later changes.',
          links: [
            {
              label: 'Evidence · ' + change.locator,
              url: change.evidence,
            },
            {
              label: change.sourceTitle + ' · ' + change.sourceLabel,
              url: change.sourceUrl,
            },
            {
              label: change.targetTitle + ' · ' + change.targetLabel,
              url: change.targetUrl,
            },
          ],
        })
      }
    }
  }
  return steps
}
