import { directory } from './catalog'
import type { Citation } from './govinfo-preview'

export function federalIssuer(name: string) {
  const normalize = (value: string) => value.trim().toLowerCase().replace(/^u\.s\. /, '')
  return directory.find(item => item.area === 'us/federal' && normalize(item.name) === normalize(name))
}

export function ruleIdentity(documentId: string) {
  return {
    standardKey: 'govinfo-fr-' + documentId,
    editionLabel: 'FR Doc. ' + documentId,
    kind: 'Federal Register rule',
  }
}

export type RuleReview = Pick<Citation, 'title' | 'issuedOn' | 'issuer' | 'sourceUrl'> & {
  documentId: string
  confirmed: boolean
}
