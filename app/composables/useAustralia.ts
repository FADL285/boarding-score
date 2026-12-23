import { useEventListener, useLocalStorage } from '@vueuse/core'
import { assessAustralia, australiaRules, australiaSample, readAustraliaAnswers } from '~~/lib/australia'
import type { AustraliaAnswers, AustraliaDates, AustraliaTrial } from '~~/lib/australia'
import { DatesRefused, isDate } from '~~/lib/core'

type Invite = { date: string, application: string, score: number | null, relationshipChanged: boolean }
type Saved = { answers: AustraliaAnswers, invite: Invite }

const noInvite: Invite = { date: '', application: '', score: null, relationshipChanged: false }

function read(raw: string): Saved | null {
  try {
    const stored = JSON.parse(raw)
    const invite = stored?.invite
    return {
      answers: readAustraliaAnswers(stored?.answers),
      invite: {
        date: isDate(invite?.date) ? invite.date : '',
        application: isDate(invite?.application) ? invite.application : '',
        score: Number.isInteger(invite?.score) && invite.score > 0 ? invite.score : null,
        relationshipChanged: invite?.relationshipChanged === true
      }
    }
  } catch {
    return null
  }
}

function useToday() {
  const today = useState('today', () => new Date().toISOString().slice(0, 10))
  function refresh(): void {
    const now = new Date()
    today.value = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  }
  onMounted(() => {
    refresh()
    useEventListener(document, 'visibilitychange', refresh)
  })
  return today
}

export function useAustralia() {
  const today = useToday()
  const saved = useLocalStorage<Saved | null>('boarding-score:australia', null, {
    initOnMounted: true,
    serializer: { read, write: value => JSON.stringify(value) }
  })
  const trial = ref<AustraliaTrial>({})

  /** A birth date from storage may lie after today, and would then stop every calculation. */
  const answers = computed<AustraliaAnswers>(() => {
    const stored = saved.value?.answers ?? australiaSample
    return stored.birthDate && stored.birthDate >= today.value ? { ...stored, birthDate: null } : stored
  })
  const invite = computed(() => saved.value?.invite ?? noInvite)

  function change(patch: Partial<AustraliaAnswers>): void {
    saved.value = { answers: { ...answers.value, ...patch }, invite: invite.value }
  }
  function changeInvite(patch: Partial<Invite>): void {
    saved.value = { answers: answers.value, invite: { ...invite.value, ...patch } }
  }
  function clear(): void {
    saved.value = null
    trial.value = {}
  }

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
      return { version, estimate, assessment: estimate() }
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

  return { today, saved, answers, invite, trial, trials, invited, tests, change, changeInvite, clear }
}
