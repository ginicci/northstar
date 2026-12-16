import { generateText } from 'ai'
import { aiMode } from '@/lib/credits/config'
import type { FeatureDefinition } from './features'

export const LIVE_MODEL = 'anthropic/claude-sonnet-5.5'
const STEP_TIMEOUT_MS = 90_000

export const STAND_IN_NOTICE = 'Development stand-in: no AI model was called and nothing was billed by AI Gateway.'

function excerpt(input: string, words: number) {
  return input.split(/\s+/).filter(Boolean).slice(0, words).join(' ')
}

/** Deterministic, free output with the same shape as a live run, for development. */
export function standInOutput(feature: FeatureDefinition, input: string) {
  const topic = excerpt(input, 14)
  const sections = feature.steps.map((step, index) => {
    const lines = [
      `## ${step.title}`,
      `Working from: "${topic}"`,
      `- Point ${index + 1}.1: the most important question to answer about this.`,
      `- Point ${index + 1}.2: an option worth comparing, with its main trade-off.`,
      `- Point ${index + 1}.3: one concrete next step you could take this week.`,
    ]
    return lines.join('\n')
  })
  return [STAND_IN_NOTICE, '', ...sections].join('\n\n')
}

export async function runFeature(feature: FeatureDefinition, input: string, mode = aiMode()) {
  if (mode === 'stand-in') return standInOutput(feature, input)

  const outputs: string[] = []
  for (const step of feature.steps) {
    const prior = outputs.length
      ? `\n\nWork from the previous agents:\n${outputs.join('\n\n')}`
      : ''
    const { text } = await generateText({
      model: LIVE_MODEL,
      instructions: step.instructions,
      prompt: `Request from the customer:\n${input}${prior}`,
      abortSignal: AbortSignal.timeout(STEP_TIMEOUT_MS),
    })
    if (!text.trim()) throw new Error(`Empty response from step "${step.title}"`)
    outputs.push(feature.steps.length > 1 ? `## ${step.title}\n\n${text.trim()}` : text.trim())
  }
  return outputs.join('\n\n')
}
