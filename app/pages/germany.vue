<script setup lang="ts">
import { assessGermany, germanyRules, germanySample, readGermanyAnswers } from '~~/lib/germany'

const { today, isSaved, canUndo, answers, assessment, change, tryOut, undo, clear } = useCalculator(
  'germany', germanySample, readGermanyAnswers, (answers, assessed) => assessGermany(answers, { assessed }))
</script>

<template>
  <PointsCalculator
    country="germany"
    :rules="germanyRules"
    :assessment="assessment"
    :answers="answers"
    :today="today"
    :saved="isSaved"
    :can-undo="canUndo"
    @clear="clear"
    @try="tryOut"
    @undo="undo"
  >
    <GermanyForm
      :answers="answers"
      :today="today"
      @change="change"
    />
    <template #sources>
      <p class="mt-3 text-muted">
        <SourceNote :value="{ ...germanyRules, sources: ['de_20a', 'de_18'] }" />
      </p>
      <p class="mt-2 text-muted">
        {{ $t('germany.funds') }} <SourceNote :value="germanyRules.livingCosts" />
      </p>
    </template>
  </PointsCalculator>
</template>
