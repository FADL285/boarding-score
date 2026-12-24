/** Saved answers and their assessment for a calculator that depends on one date, today. */
export function useCalculator<A extends { birthDate: string | null }, R>(key: string, sample: A, read: (stored: unknown) => A, assess: (answers: A, today: string) => R) {
  const today = useToday()
  const { state, ...saved } = useSaved(key, sample, read)

  /** A birth date from storage may lie after today, and would then stop every calculation. */
  const answers = computed<A>(() =>
    state.value.birthDate && state.value.birthDate >= today.value ? { ...state.value, birthDate: null } : state.value)
  const assessment = computed(() => assess(answers.value, today.value))

  return { ...saved, today, answers, assessment }
}
