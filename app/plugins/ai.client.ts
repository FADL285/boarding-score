export default defineNuxtPlugin({
  // Before the router, which drops the query of a page built ahead of time.
  enforce: 'pre',
  setup(app) {
    const { takeCode, watchTabs } = useAi()
    if (location.pathname === '/openrouter') takeCode()
    app.hook('app:mounted', watchTabs)
  }
})
