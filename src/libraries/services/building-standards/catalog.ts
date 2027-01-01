export const resources = [
  'jurisdictions',
  'authorities',
  'standards',
  'editions',
  'provisions',
  'adoptions',
  'relationships',
] as const
export type Resource = typeof resources[number]
export function isResource(value: string): value is Resource {
  return resources.some(item => item === value)
}
export type Field = {
  key: string
  type: 'text' | 'url' | 'date' | 'number' | 'rights' | 'textarea' | 'relationship'
  reference?: Resource
  optional?: boolean
  bulk?: boolean
}
const field = (key: string, options: Partial<Field> = {}): Field => ({
  key,
  type: 'text',
  ...options,
})
const reference = (key: string, reference: Resource, optional = false) => field(key, {
  reference,
  optional,
  type: 'number',
})
const date = (key: string) => field(key, {
  type: 'date',
  optional: true,
  bulk: true,
})
const kind = field('kind', { bulk: true })
const source = field('source_url', { type: 'url' })
const revision = field('revision', { type: 'number' })
export const catalog = {
  jurisdictions: {
    table: 'building_jurisdictions',
    fields: [
      field('name'),
      field('jurisdiction_key'),
      kind,
      reference('parent_id', 'jurisdictions', true),
    ],
  },
  authorities: {
    table: 'building_authorities',
    fields: [
      field('name'),
      field('authority_key'),
      field('official_url', {
        type: 'url',
        bulk: true,
      }),
    ],
  },
  standards: {
    table: 'building_standards',
    fields: [
      field('title'),
      field('standard_key'),
      kind,
      reference('issuer_id', 'authorities'),
    ],
  },
  editions: {
    table: 'building_standard_editions',
    fields: [
      field('edition_label'),
      reference('standard_id', 'standards'),
      revision,
      source,
      field('rights_status', {
        type: 'rights',
        bulk: true,
      }),
      date('published_on'),
    ],
  },
  provisions: {
    table: 'building_standard_provisions',
    fields: [
      field('heading'),
      field('locator'),
      reference('edition_id', 'editions'),
      revision,
      field('source_url', {
        type: 'url',
        bulk: true,
      }),
      field('summary', {
        type: 'textarea',
        optional: true,
      }),
    ],
  },
  adoptions: {
    table: 'building_standard_adoptions',
    fields: [
      field('adoption_key'),
      reference('jurisdiction_id', 'jurisdictions'),
      reference('authority_id', 'authorities'),
      reference('edition_id', 'editions'),
      reference('provision_id', 'provisions', true),
      revision,
      field('instrument_url', { type: 'url' }),
      field('scope_note', {
        type: 'textarea',
        optional: true,
      }),
      date('effective_on'),
      date('mandatory_on'),
      date('ends_on'),
    ],
  },
  relationships: {
    table: 'building_standard_relationships',
    fields: [
      field('relationship_type', { type: 'relationship' }),
      reference('source_edition_id', 'editions'),
      reference('target_edition_id', 'editions'),
      field('evidence_url', { type: 'url' }),
      field('evidence_locator'),
      date('effective_on'),
      revision,
    ],
  },
}
export const relationshipTypes = [
  'amends',
  'corrects',
  'postpones',
  'withdraws',
  'supersedes',
]
export const rights = [
  'unknown',
  'link_only',
  'licensed',
  'public_domain',
]
export const transitions: Record<string, Record<string, string>> = {
  draft: { review: 'reviewed' },
  reviewed: {
    reopen: 'draft',
    publish: 'published',
  },
  published: {
    withdraw: 'withdrawn',
    supersede: 'superseded',
  },
}
export const label = (value: string) => value === 'relationships' ? 'Regulatory History'
  : value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())
// Browse paths group organizations for discovery. They do not establish legal applicability.
export const directory = [
  {
    key: 'us-hud',
    name: 'U.S. Department of Housing and Urban Development',
    url: 'https://www.hud.gov/',
    area: 'us/federal',
    topic: 'Housing',
  },
  {
    key: 'us-fema',
    name: 'Federal Emergency Management Agency',
    url: 'https://www.fema.gov/',
    area: 'us/federal',
    topic: 'Hazard mitigation',
  },
  {
    key: 'us-doe',
    name: 'U.S. Department of Energy',
    url: 'https://www.energy.gov/',
    area: 'us/federal',
    topic: 'Energy',
  },
  {
    key: 'us-doj',
    name: 'U.S. Department of Justice',
    url: 'https://www.justice.gov/',
    area: 'us/federal',
    topic: 'Accessibility',
  },
  {
    key: 'us-icc',
    name: 'International Code Council',
    url: 'https://www.iccsafe.org/',
    area: 'us/national/model-codes',
    topic: 'Building and residential codes',
  },
  {
    key: 'us-nfpa',
    name: 'National Fire Protection Association',
    url: 'https://www.nfpa.org/',
    area: 'us/national/technical-standards',
    topic: 'Fire and electrical safety',
  },
  {
    key: 'us-asce',
    name: 'American Society of Civil Engineers',
    url: 'https://www.asce.org/',
    area: 'us/national/technical-standards',
    topic: 'Structural loads',
  },
  {
    key: 'us-ashrae',
    name: 'ASHRAE',
    url: 'https://www.ashrae.org/',
    area: 'us/national/technical-standards',
    topic: 'Mechanical systems',
  },
  {
    key: 'us-astm',
    name: 'ASTM International',
    url: 'https://www.astm.org/',
    area: 'us/national/technical-standards',
    topic: 'Materials and testing',
  },
  {
    key: 'us-awc',
    name: 'American Wood Council',
    url: 'https://awc.org/',
    area: 'us/national/technical-standards',
    topic: 'Wood',
  },
  {
    key: 'us-aci',
    name: 'American Concrete Institute',
    url: 'https://www.concrete.org/',
    area: 'us/national/technical-standards',
    topic: 'Concrete',
  },
  {
    key: 'us-aisc',
    name: 'American Institute of Steel Construction',
    url: 'https://www.aisc.org/',
    area: 'us/national/technical-standards',
    topic: 'Steel',
  },
  {
    key: 'us-iapmo',
    name: 'International Association of Plumbing and Mechanical Officials',
    url: 'https://www.iapmo.org/',
    area: 'us/national/model-codes',
    topic: 'Plumbing and mechanical codes',
  },
  {
    key: 'us-ca-cbsc',
    name: 'California Building Standards Commission',
    url: 'https://www.dgs.ca.gov/bsc/',
    area: 'us/states/ca',
    topic: 'California',
  },
  {
    key: 'us-or-bcd',
    name: 'Oregon Building Codes Division',
    url: 'https://www.oregon.gov/bcd/',
    area: 'us/states/or',
    topic: 'Oregon',
  },
  {
    key: 'us-az-leg',
    name: 'Arizona State Legislature',
    url: 'https://www.azleg.gov/',
    area: 'us/states/az',
    topic: 'Arizona legislation',
  },
]
export const areas = [...new Set(directory.flatMap(({ area }) => {
  const parts = area.split('/')
  return parts.map((_, i) => parts.slice(0,i+1).join('/'))
}))]
export type Row = Record<string, string | number | null> & {
  id: number
  stamp: string
  review_status?: string
}
