import { assessCanada, canadaRules, canadaSample, readCanadaAnswers } from '~~/lib/canada'

export function useCanada() {
  /** A device clock set before the rules began must not stop the page. */
  return useCalculator('canada', canadaSample, readCanadaAnswers, (answers, today) =>
    assessCanada(answers, { assessed: today < canadaRules.crs.from ? canadaRules.crs.from : today }))
}
