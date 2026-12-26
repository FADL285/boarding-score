import { assessAustralia, australiaRules, australiaSample, readAustraliaAnswers } from '~~/lib/australia'
import type { AustraliaAnswers, AustraliaDates, AustraliaTrial } from '~~/lib/australia'
import { DatesRefused, isDate } from '~~/lib/core'

type Invite = { date: string, application: string, score: number | null, relationshipChanged: boolean }
type State = { answers: AustraliaAnswers, invite: Invite }

const initial: State = { answers: australiaSample, invite: { date: '', application: '', score: null, relationshipChanged: false } }

function read(stored: unknown): State {
  const { answers, invite } = (stored ?? {}) as { answers?: unknown, invite?: Record<string, unknown> }
  const score = invite?.score
  return {
    answers: readAustraliaAnswers(answers),
    invite: {
      date: isDate(invite?.date) ? invite.date : '',
      application: isDate(invite?.application) ? invite.application : '',
      score: Number.isInteger(score) && (score as number) > 0 ? score as number : null,
      relationshipChanged: invite?.relationshipChanged === true
    }
  }
}

export function useAustralia() {
  const today = useToday()
  const { state, isSaved, canUndo, change, tryOut, undo, clear } = useSaved('australia', initial, read)
  const trial = ref<AustraliaTrial>({})

  /** A birth date from storage may lie after today, and would then stop every calculation. */
  const answers = computed<AustraliaAnswers>(() => {
    const stored = state.value.answers
    return stored.birthDate && stored.birthDate >= today.value ? { ...stored, birthDate: null } : stored
  })
  const invite = computed(() => state.value.invite)

  const invited = computed(() => {
    const { date, application, score, relationshipChanged } = invite.value
    if (!date || !application || !score) return null
    const dates: AustraliaDates = { assessed: today.value, invitation: date, application, invited: { score, relationshipChanged } }
    try {
      return { dates, assessment: assessAustralia(answers.value, dates), error: null }
    } catch (error) {
      if (error instanceof DatesRefused) return { dates, assessment: null, error: error.code }
      throw error
    }
  })

  /** Each test still open, dated today or as close to today as its rules allow. */
  const tests = computed(() => australiaRules.versions
    .filter(version => version.until === null || version.until >= today.value)
    .map((version) => {
      const date = today.value < version.from ? version.from : today.value
      const dates = invited.value?.assessment?.ruleVersion === version.id
        ? invited.value.dates
        : { assessed: today.value, invitation: date, application: date }
      const estimate = (picked?: AustraliaTrial) => assessAustralia(answers.value, dates, picked)
      const assessment = estimate()
      /** What a change adds under this test, whichever test suggested it. */
      const gain = (patch: Partial<AustraliaAnswers>): number => assessAustralia({ ...answers.value, ...patch }, dates).score.guaranteed - assessment.score.guaranteed
      return { version, estimate, assessment, gain }
    }))

  const trials = computed(() => {
    const test = tests.value.find(({ assessment }) => assessment.score.unresolved.length)
    if (!test) return null
    const open = test.assessment.score.unresolved.map(item => item.id)
    const picked: AustraliaTrial = {
      ...(open.includes('state_group') && trial.value.stateGroup ? { stateGroup: trial.value.stateGroup } : {}),
      ...(open.includes('priority_skills') && trial.value.prioritySkills ? { prioritySkills: true } : {})
    }
    return { open, result: Object.keys(picked).length ? test.estimate(picked).score.guaranteed : null }
  })

  return {
    today, isSaved, canUndo, answers, invite, trial, trials, invited, tests, undo,
    change: (patch: Partial<AustraliaAnswers>) => change({ answers: { ...answers.value, ...patch } }),
    tryOut: (patch: Partial<AustraliaAnswers>) => tryOut({ answers: { ...answers.value, ...patch } }),
    changeInvite: (patch: Partial<Invite>) => change({ invite: { ...invite.value, ...patch } }),
    clear: () => {
      clear()
      trial.value = {}
    }
  }
}
