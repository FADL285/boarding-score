import { assessCanada, canadaRules, canadaSample, readCanadaAnswers } from '~~/lib/canada'
import type { CanadaAnswers } from '~~/lib/canada'

export function useCanada() {
  const today = useToday()
  const { state, isSaved, canUndo, change, tryOut, undo, clear } = useSaved('canada', canadaSample, readCanadaAnswers)

  /** A birth date from storage may lie after today, and would then stop every calculation. */
  const answers = computed<CanadaAnswers>(() =>
    state.value.birthDate && state.value.birthDate >= today.value ? { ...state.value, birthDate: null } : state.value)
  /** A device clock set before the rules began must not stop the page. */
  const assessed = computed(() => today.value < canadaRules.crs.from ? canadaRules.crs.from : today.value)
  const assessment = computed(() => assessCanada(answers.value, { assessed: assessed.value }))

  return { today, isSaved, canUndo, answers, assessment, change, tryOut, undo, clear }
}
