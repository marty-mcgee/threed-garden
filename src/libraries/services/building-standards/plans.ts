import type { PublishedReferences } from './library'
import { researchSteps } from './research'

export type Reference = {
  id: number | null
  name: string
  area: string
  key: string
  url: string
  editions: PublishedReferences | null
}


export const states = [
  { name: 'California', area: 'us/states/ca' },
  { name: 'Oregon', area: 'us/states/or' },
  { name: 'Arizona', area: 'us/states/az' },
]

export const steps = [
  {
    key: 'building',
    title: 'What are you planning?',
    hint: 'Choose the closest description. You can revisit it later.',
    choices: [
      'House',
      'Manufactured home',
      'Apartment building',
      'Commercial building',
      'Other structure',
    ],
  },
  {
    key: 'use',
    title: 'Who will use the space?',
    hint: 'Choose the main use. For mixed uses, check each one with the reviewing office.',
    choices: [
      'Private household',
      'Rental residents',
      'Employees',
      'Customers or visitors',
      'Mixed use',
    ],
  },
  {
    key: 'work',
    title: 'What work do you have in mind?',
    hint: 'The questions to ask can change when you alter an existing building.',
    choices: [
      'New construction',
      'Addition',
      'Renovation',
      'Change of use',
      'Deck or outdoor structure',
      'Energy upgrade',
    ],
  },
  {
    key: 'state',
    title: 'Where are you considering building?',
    hint: 'No address needed. Skip this question to compare all three states.',
    choices: [],
  },
  {
    key: 'timing',
    title: 'When do you expect to apply?',
    hint: 'An approximate permit month can help you ask about changes between editions.',
    choices: [],
  },
] as const

export type Answers = Partial<Record<typeof steps[number]['key'], string>>


export function planFor(answers: Answers, sources: Reference[]) {
  const state = states.find(item => item.name === answers.state)
  const offices = sources.filter(source => state ? source.area === state.area : states.some(item => item.area === source.area))
  const topics = [
    answers.building === 'Manufactured home' && {
      key: 'us-hud',
      question: 'Which housing standards cover the home itself, and who reviews installation and site work?',
    },
    ['Customers or visitors', 'Mixed use'].includes(answers.use ?? '') && {
      key: 'us-doj',
      question: 'Which accessibility guidance should I check for the operator and the people using this space?',
    },
    answers.work === 'Energy upgrade' && {
      key: 'us-doe',
      question: 'Which energy guidance covers the systems I plan to replace?',
    },
  ].filter(topic => !!topic)
  const tasks = researchSteps(state?.name, answers.timing, offices, topics.map(topic => ({
    question: topic.question,
    source: sources.find(source => source.key === topic.key),
  })))

  return {
    state,
    offices,
    topics,
    tasks,
  }
}

export type Draft = {
  title: string
  tags: string[]
  projects: number[]
  answers: Answers
  reviewed: string[]
  resume: string
}

export type Saved = Draft & {
  savedQuestions: string[]
  references: {
    authorityId: number | null
    standardId: number | null
    editionId: number | null
    relationshipId: number | null
  }[]
  id: number
  revision: number
  updated: string
}

export type Library = {
  projects: { id: number, name: string }[]
  sessions: Saved[]
}

export function reviewKey(task: ReturnType<typeof researchSteps>[number]) {
  return task.key + '@' + (task.revision ?? 1)
}
