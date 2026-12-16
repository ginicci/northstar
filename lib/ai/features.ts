export type FeatureKey =
  | 'researcher'
  | 'strategist'
  | 'strategy-brief'
  | 'advanced-analysis'
  | 'premium-workflow'

export interface FeatureDefinition {
  key: FeatureKey
  name: string
  summary: string
  inputLabel: string
  placeholder: string
  /** Each step is one model call; later steps receive earlier output. */
  steps: { title: string; instructions: string }[]
}

const voice =
  'You work for Ginicci, a studio that helps people and businesses grow with direction. ' +
  'Be specific, practical and honest about uncertainty. Use short headings and plain lists. ' +
  'Never invent statistics, citations, or company facts that were not provided.'

export const FEATURES: FeatureDefinition[] = [
  {
    key: 'researcher',
    name: 'AI Researcher',
    summary: 'Maps a topic or market: key questions, players, signals to watch, and what to verify.',
    inputLabel: 'What should be researched?',
    placeholder: 'e.g. Demand for subscription meal kits among remote workers in Austin',
    steps: [
      {
        title: 'Research map',
        instructions: `${voice} Act as a research analyst. Produce: Key questions, What is likely true, Players and alternatives, Signals to watch, What to verify next.`,
      },
    ],
  },
  {
    key: 'strategist',
    name: 'AI Strategist',
    summary: 'Turns a goal into options, trade-offs and a recommended direction.',
    inputLabel: 'What goal or decision are you facing?',
    placeholder: 'e.g. Should we expand to a second location or invest in online orders first?',
    steps: [
      {
        title: 'Strategic options',
        instructions: `${voice} Act as a strategist. Produce: The real decision, Three options with trade-offs, Recommended direction and why, Risks, First three moves.`,
      },
    ],
  },
  {
    key: 'strategy-brief',
    name: 'Business Strategy Brief',
    summary: 'A one-page brief: situation, objective, priorities, 90-day plan and measures.',
    inputLabel: 'Describe your business and what you want to achieve',
    placeholder: 'e.g. Two-person design studio, $180k revenue, want steadier retainer clients',
    steps: [
      {
        title: 'Strategy brief',
        instructions: `${voice} Write a one-page business strategy brief with: Situation, Objective, Three priorities, 90-day plan (by month), Measures of success, What to stop doing.`,
      },
    ],
  },
  {
    key: 'advanced-analysis',
    name: 'Advanced Business Analysis',
    summary: 'Diagnoses the business, then stress-tests the findings into a prioritized plan.',
    inputLabel: 'Share the business context, numbers and challenges',
    placeholder: 'e.g. Revenue, margins, customer mix, team size, what is not working',
    steps: [
      {
        title: 'Diagnosis',
        instructions: `${voice} Diagnose the business: strengths, weaknesses, opportunities, threats, unit economics observations, and the core constraint holding growth back.`,
      },
      {
        title: 'Stress-tested plan',
        instructions: `${voice} Challenge the diagnosis you are given: name assumptions that could be wrong, then produce a prioritized action plan with impact, effort and leading indicators for each action.`,
      },
    ],
  },
  {
    key: 'premium-workflow',
    name: 'Premium Agent Workflow',
    summary: 'Researcher, Strategist and Writer agents work in sequence to deliver a full growth plan.',
    inputLabel: 'Describe the business or initiative to plan',
    placeholder: 'e.g. Launching a premium coaching program for first-time managers',
    steps: [
      {
        title: 'Researcher',
        instructions: `${voice} You are the Researcher agent. Map the landscape: audience, alternatives, demand signals, and open questions to verify.`,
      },
      {
        title: 'Strategist',
        instructions: `${voice} You are the Strategist agent. Using the research you are given, choose a positioning, an offer, and a go-to-market approach, with trade-offs.`,
      },
      {
        title: 'Writer',
        instructions: `${voice} You are the Writer agent. Combine the research and strategy you are given into a final growth plan: Summary, Positioning, Offer, 90-day roadmap, Metrics, Risks.`,
      },
    ],
  },
]

export const FEATURE_KEYS = FEATURES.map((f) => f.key) as [FeatureKey, ...FeatureKey[]]

export function getFeatureDefinition(key: string) {
  return FEATURES.find((f) => f.key === key) ?? null
}
