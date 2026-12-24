<script setup lang="ts">
import { assessAustria, austriaRules, austriaSample, readAustriaAnswers } from '~~/lib/austria'

const { today, isSaved, canUndo, answers, assessment, change, tryOut, undo, clear } = useCalculator(
  'austria', austriaSample, readAustriaAnswers, (answers, assessed) => assessAustria(answers, { assessed }))
</script>

<template>
  <PointsCalculator
    country="austria"
    :rules="austriaRules"
    :assessment="assessment"
    :answers="answers"
    :today="today"
    :saved="isSaved"
    :can-undo="canUndo"
    @clear="clear"
    @try="tryOut"
    @undo="undo"
  >
    <AustriaForm
      :answers="answers"
      :today="today"
      @change="change"
    />
  </PointsCalculator>
</template>
