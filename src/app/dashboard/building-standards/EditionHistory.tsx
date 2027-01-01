import type { PublishedReferences } from '@/libraries/services/building-standards/library'

type Props = {
  edition: PublishedReferences[number]
  month?: string
}

function datePrompt(date: string, month?: string) {
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return ''
  const effective = date.slice(0, 7)
  if (effective === month) return 'Same month as your application. Confirm the exact day.'
  return effective < month ? 'Before your planned month. Check for later changes.'
    : 'After your planned month. Ask about transition rules.'
}

export function EditionHistory({ edition, month }: Props) {
  if (!edition.history) return <p className="text-xs text-muted-foreground">Regulatory history unavailable.</p>
  if (!edition.history.length && !edition.historyLimited) {
    return <p className="text-xs text-muted-foreground">No published changes shown for this Edition. Check the official source.</p>
  }
  return <div className="space-y-2 border-l-2 pl-3 text-xs leading-relaxed">
    <h4 className="font-semibold">Published regulatory history</h4>
    {edition.historyLimited && <p>Limited to the 25 most recently verified relationships for this source selection.</p>}
    {edition.history.map(change => <div key={change.id} className="space-y-1">
      <p>
        <a className="underline" target="_blank" rel="noreferrer" href={change.sourceUrl}>{change.sourceTitle} · {change.sourceLabel}</a>
        {' '}<strong>{change.type}</strong>{' '}
        <a className="underline" target="_blank" rel="noreferrer" href={change.targetUrl}>{change.targetTitle} · {change.targetLabel}</a>
      </p>
      <p>{change.effectiveOn
        ? <>Recorded effective date <time dateTime={change.effectiveOn}>{change.effectiveOn}</time>. {datePrompt(change.effectiveOn, month)}</>
        : 'Effective date not recorded. Check the evidence for timing.'}</p>
      <a className="underline" target="_blank" rel="noreferrer" href={change.evidence}>Evidence · {change.locator}</a>
      {change.verifiedOn && <span> · Verified {change.verifiedOn}</span>}
    </div>)}
    <p className="text-muted-foreground">Confirm local applicability and any subsequent changes with the reviewing office.</p>
  </div>
}
