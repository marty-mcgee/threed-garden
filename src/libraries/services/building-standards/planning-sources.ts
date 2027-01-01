type PlanningInput = {
  timing?: string
  building?: string
}

function windowNote(month: string | undefined, start: string, mandatory = start) {
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return 'Ask which date controls the edition.'
  if (month < start) return 'Your month precedes this transition. Ask for the earlier edition.'
  if (month < mandatory) return 'Your month falls in the phase-in. Ask which edition options are available.'
  return 'Your month is on or after this transition. Check for later changes.'
}

// Editorial reading links only. Catalog identities and publication stay with the library.
export function planningSources(key: string, { timing, building }: PlanningInput) {
  switch (key) {
    case 'us-ca-cbsc':
      return [{
        title: 'California Title 24',
        url: 'https://www.dgs.ca.gov/BSC/Codes',
        note: 'The 2025 edition took effect January 1, 2026. ' + windowNote(timing, '2026-01') + ' Confirm the relevant parts and local amendments.',
      }]
    case 'us-or-bcd': {
      const residential = {
        title: 'Oregon Residential Specialty Code',
        url: 'https://www.oregon.gov/bcd/codes-stand/pages/orsc-adoption.aspx',
        note: '2026 ORSC Chapter 1 became mandatory October 1, 2026. Construction chapters phase in from October 1, 2026 to April 1, 2027. Section R109.1.7 follows Chapter 11’s April deadline. ' + windowNote(timing, '2026-10', '2027-04'),
      }
      const structural = {
        title: 'Oregon Structural Specialty Code',
        url: 'https://www.oregon.gov/bcd/codes-stand/Pages/commercial-structures.aspx',
        note: '2025 OSSC construction provisions took effect October 1, 2025 and became mandatory April 1, 2026. ' + windowNote(timing, '2025-10', '2026-04'),
      }
      if (building === 'House') return [residential]
      if (building === 'Commercial building') return [structural]
      return [
        residential,
        structural,
      ]
    }
    case 'us-az-leg':
      return [
        {
          title: 'Arizona municipal adoption (§ 9-802)',
          url: 'https://www.azleg.gov/ars/9/00802.htm',
          note: 'Inside a city or town? Ask for the local ordinance, edition and amendments adopted by reference.',
        },
        {
          title: 'Arizona county authority (§ 11-861)',
          url: 'https://azleg.gov/ars/11/00861.htm',
          note: 'Outside municipal boundaries? Ask the county about zoning, code coverage and the adoption date.',
        },
      ]
    case 'us-hud':
      return [
        {
          title: 'HUD rule · 89 FR 75704',
          url: 'https://www.govinfo.gov/content/pkg/FR-2024-09-16/html/2024-20545.htm',
          note: 'Historical example. Compare the original effective date with the later notice.',
        },
        {
          title: 'HUD postponement · 2025-03038',
          url: 'https://www.govinfo.gov/content/pkg/FR-2025-02-25/html/2025-03038.htm',
          note: 'Read the Dates section and check subsequent actions before relying on any date.',
        },
      ]
    case 'us-doj':
      return [{
        title: 'DOJ guidance on ADA Title III',
        url: 'https://www.ada.gov/topics/title-iii/',
        note: 'Check how the business serves the public and which spaces visitors can access.',
      }]
    case 'us-doe':
      return [{
        title: 'DOE state energy code portal',
        url: 'https://www.energycodes.gov/state-portal',
        note: 'Compare state energy code information with the local requirements for your upgrade.',
      }]
    default:
      return []
  }
}
