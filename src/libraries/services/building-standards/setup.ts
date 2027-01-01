import { directory } from './catalog'

// Snapshot from docs/plans/building-standards-url-review.md. Never infer approval from HTTP status.
type Access = '200' | '403 blocked' | 'confirmed unavailable' | 'unverified'
const review: Record<string, {
  reference: string
  website: Access
  source: Access
  browserVerifiedOn?: string
  redirectedTo?: string
}> = {
  'us-hud': {
    reference: 'https://www.hud.gov/hud-partners/manufactured-home',
    website: '200',
    source: '200',
  },
  'us-fema': {
    reference: 'https://www.fema.gov/sites/default/files/documents/fema_building-codes-toolkit.pdf#page=29',
    website: '200',
    source: '200',
  },
  'us-doe': {
    reference: 'https://www.energy.gov/cmei/femp/federal-building-energy-efficiency-rules-and-requirements',
    website: '200',
    source: '200',
  },
  'us-doj': {
    reference: 'https://www.ada.gov/law-and-regs/design-standards/2010-stds/',
    website: '200',
    source: '200',
  },
  'us-icc': {
    reference: 'https://www.iccsafe.org/products-and-services/i-codes/the-i-codes/',
    website: '200',
    source: '200',
  },
  'us-nfpa': {
    reference: 'https://www.nfpa.org/codes-and-standards/nfpa-70-standard-for-electrical-wiring/70',
    website: '200',
    source: '200',
  },
  'us-asce': {
    reference: 'https://www.asce.org/publications-and-news/codes-and-standards/asce-sei-7-22',
    website: '200',
    source: '200',
  },
  'us-ashrae': {
    browserVerifiedOn: 'December 31, 2026',
    reference: 'https://www.ashrae.org/technical-resources/bookstore/standard-90-1',
    website: '403 blocked',
    source: '403 blocked',
  },
  'us-astm': {
    browserVerifiedOn: 'December 31, 2026',
    reference: 'https://store.astm.org/products-services/standards-and-publications/standards/building-standards.html',
    website: '403 blocked',
    source: '200',
  },
  'us-awc': {
    reference: 'https://awc.org/resources/2024-nds',
    website: '200',
    source: '200',
  },
  'us-aci': {
    reference: 'https://www.concrete.org/topicsinconcrete/318buildingcodeportal.aspx',
    website: '200',
    source: '200',
  },
  'us-aisc': {
    browserVerifiedOn: 'December 31, 2026',
    reference: 'https://www.aisc.org/aisc/publications/current-standards/aisc-360',
    website: '403 blocked',
    source: '403 blocked',
  },
  'us-iapmo': {
    reference: 'https://iapmo.org/codes-standards-development/code-development/uniform-plumbing-code/',
    website: '200',
    redirectedTo: 'iapmo.org',
    source: '200',
  },
  'us-ca-cbsc': {
    reference: 'https://www.dgs.ca.gov/BSC/Codes',
    website: '200',
    source: '200',
  },
  'us-or-bcd': {
    reference: 'https://www.oregon.gov/bcd/codes-stand/pages/residential-structures.aspx',
    website: '200',
    redirectedTo: 'www.oregon.gov/bcd/Pages/index.aspx',
    source: '200',
  },
  'us-az-leg': {
    reference: 'https://azleg.gov/ars/11/00861.htm',
    website: '200',
    source: '200',
  },
}

export function accessLabel(result: Access) {
  if (result === '200') return 'Accessible · HTTP 200'
  if (result === '403 blocked') return 'Automated access restricted · HTTP 403'
  if (result === 'confirmed unavailable') return 'Unavailable'
  return 'Needs review'
}

type Authority = {
  name: string
  officialUrl: string
  authorityKey: string
}
export function compareAuthorities(saved: Authority[]) {
  const normalize = (url: string) => url.replace(/\/+$/, '').toLowerCase()
  return directory.map(item => {
    const matches = saved.filter(row => row.authorityKey === item.key
      || row.name.trim().toLowerCase() === item.name.toLowerCase()
      || normalize(row.officialUrl) === normalize(item.url))
    const exact = matches.length === 1 && matches[0].authorityKey === item.key
      && matches[0].name === item.name && matches[0].officialUrl === item.url
    const snapshot = review[item.key]
    return {
      ...item,
      ...snapshot,
      restricted: snapshot.website === '403 blocked' || snapshot.source === '403 blocked',
      status: exact ? 'Matches' : matches.length ? 'Conflict' : 'Missing',
    }
  })
}
