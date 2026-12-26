<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import { freeModel, keyProblem, providers } from '~~/lib/ai'
import type { ProviderId } from '~~/lib/ai'

const { t, locale } = useI18n()
const localePath = useLocalePath()
const { enabled, connection, signIn, connect, disconnect, deleteEverything, startSignIn } = useAi()
const { open: chatOpen } = useChatPage()
const ready = useMounted()

const picked = ref<ProviderId>(enabled[0] ?? 'openrouter')
const key = ref('')
const remember = ref(false)
const problem = ref<ReturnType<typeof keyProblem>>(null)
const erased = ref<'done' | 'failed' | null>(null)

if (!enabled.length) useSeoMeta({ robots: 'noindex' })
const heading = useTemplateRef('heading')
const company = computed(() => providers[connection.value?.provider ?? picked.value])
const model = computed({
  get: () => connection.value?.model ?? '',
  set: (id) => {
    if (connection.value) connect(connection.value.provider, connection.value.key, connection.value.remember, id)
  }
})
watch([picked, key], () => {
  problem.value = null
  erased.value = null
})

function save(): void {
  const value = key.value.trim()
  problem.value = keyProblem(picked.value, value)
  if (problem.value) return
  connect(picked.value, value, remember.value)
  key.value = ''
  // The form is gone, so this is where a keyboard or screen reader continues.
  void nextTick(() => heading.value?.focus())
}
async function erase(): Promise<void> {
  // Emptied first, so nothing typed while the chats are being deleted is lost.
  key.value = ''
  remember.value = false
  const done = await deleteEverything().catch(() => false)
  void nextTick(() => erased.value = done ? 'done' : 'failed')
}

usePageMeta(() => t('connect.title'), () => t('connect.lead'))
</script>

<template>
  <div class="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.12fr] lg:grid-rows-[auto_1fr]">
    <PageHead
      :title="$t('connect.title')"
      :lead="$t('connect.lead')"
    />
    <div
      :inert="!ready"
      class="lg:col-start-2 lg:row-span-2 lg:row-start-1"
    >
      <p
        v-if="signIn === 'refused' || signIn === 'failed'"
        role="alert"
        class="mb-5 font-semibold"
      >
        {{ $t(`connect.signIn.${signIn}`) }}
      </p>
      <p v-if="!enabled.length">
        {{ $t('connect.none') }}
      </p>
      <section
        v-else-if="connection"
        aria-labelledby="connected"
      >
        <h2
          id="connected"
          ref="heading"
          tabindex="-1"
          class="text-2xl font-semibold"
        >
          {{ $t('connect.connected', { company: company.name }) }}
        </h2>
        <p class="mt-2 text-muted">
          {{ $t(connection.remember ? 'connect.kept' : 'connect.unkept') }}
        </p>
        <ChoiceField
          v-model="model"
          class="mt-2"
          :legend="$t('connect.model')"
          :options="company.models.map(item => ({ value: item.id, label: item.id === freeModel ? $t('connect.freeName') : item.name }))"
        />
        <p
          v-if="connection.provider === 'openrouter'"
          class="mt-3"
        >
          {{ $t(model === freeModel ? 'connect.free' : 'connect.paid') }}
        </p>
        <div class="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            class="chip font-semibold"
            @click="chatOpen = true"
          >
            {{ $t('askAi.open') }}
          </button>
          <button
            type="button"
            class="chip"
            @click="disconnect"
          >
            {{ $t('connect.disconnect') }}
          </button>
        </div>
        <p class="mt-5 text-muted">
          {{ $t('connect.open') }}
        </p>
        <p class="flex flex-wrap gap-x-5">
          <NuxtLink
            v-for="country in ['australia', 'canada', 'austria', 'germany'] as const"
            :key="country"
            :to="localePath(`/${country}`)"
            class="inline-flex min-h-11 items-center underline underline-offset-4"
          >{{ $t(`routes.${country}.name`) }}</NuxtLink>
        </p>
      </section>
      <template v-else>
        <ChoiceField
          v-model="picked"
          :legend="$t('connect.company')"
          :note="$t('connect.companyNote')"
          :options="enabled.map(id => ({ value: id, label: providers[id].name }))"
        />
        <TickField
          v-model="remember"
          class="mt-3 font-semibold"
          :label="$t('connect.remember')"
        />
        <p class="ps-8 text-[15px] text-muted">
          {{ $t('connect.rememberNote') }}
        </p>
        <section
          v-if="picked === 'openrouter'"
          class="mt-7"
        >
          <h2 class="text-xl font-semibold">
            {{ $t('connect.oauth.title') }}
          </h2>
          <p class="mt-1 text-muted">
            {{ $t('connect.oauth.text') }}
          </p>
          <button
            type="button"
            class="chip mt-3 font-semibold"
            @click="startSignIn(locale, remember)"
          >
            {{ $t('connect.oauth.button') }}
          </button>
        </section>
        <form
          class="mt-7"
          autocomplete="off"
          @submit.prevent="save"
        >
          <h2 class="text-xl font-semibold">
            {{ $t('connect.or') }}
          </h2>
          <label
            for="key"
            class="mt-3 block font-semibold"
          >{{ $t('connect.key', { company: company.name }) }}</label>
          <!-- No name, so a browser can never put the key in an address. -->
          <input
            id="key"
            v-model="key"
            type="password"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            dir="ltr"
            required
            aria-describedby="key-note"
            :aria-invalid="problem !== null"
            class="field mt-2 block w-full"
          >
          <p
            v-if="problem"
            role="alert"
            class="mt-2 font-semibold"
          >
            {{ $t(`connect.problem.${problem}`) }}
          </p>
          <p
            id="key-note"
            class="mt-2 text-[15px] text-muted"
          >
            {{ $t('connect.keyNote', { company: company.name }) }}
          </p>
          <p
            v-if="picked === 'gemini'"
            class="mt-2"
          >
            {{ $t('connect.gemini') }}
            <ExternalLink
              href="https://aistudio.google.com/docs/terms"
              target="_blank"
              rel="noopener noreferrer"
              class="underline underline-offset-4"
            >
              {{ $t('connect.geminiTerms') }}
            </ExternalLink>
          </p>
          <ExternalLink
            :href="company.keys"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            {{ $t('connect.keyHelp', { company: company.name }) }}
          </ExternalLink>
          <div>
            <button
              type="submit"
              class="chip mt-2 font-semibold"
            >
              {{ $t('connect.use') }}
            </button>
          </div>
        </form>
      </template>
    </div>
    <section
      :inert="!ready"
      class="border-t border-default pt-8"
    >
      <h2 class="text-xl font-semibold">
        {{ $t('connect.erase.title') }}
      </h2>
      <p class="mt-1 text-muted">
        {{ $t('connect.erase.text') }}
      </p>
      <button
        type="button"
        class="chip mt-3 font-semibold"
        @click="erase"
      >
        {{ $t('connect.erase.button') }}
      </button>
      <p
        role="status"
        class="mt-3 font-semibold"
      >
        {{ erased ? $t(`connect.erase.${erased}`) : '' }}
      </p>
    </section>
  </div>
</template>
