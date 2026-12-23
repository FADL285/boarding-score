# Hosting plan

Label: wayfinder:grilling
Status: closed
Blocked by: none

## Question

Cloudflare Workers Free or Paid at launch?

## Answer (2026-12-23)

Start on Cloudflare Workers Free. Move to Paid only on a measured need: more than 100,000 Worker requests per day, or repeated CPU limit errors (Error 1102).

## Evidence (2026-12-23)

Cloudflare Workers runs server code, so Nuxt SSR and server routes work. It is not limited to static files.

- Cloudflare's Nuxt guide deploys a server entry plus static assets: https://developers.cloudflare.com/workers/framework-guides/web-apps/more-web-frameworks/nuxt/
- Nitro preset: https://nitro.build/deploy/providers/cloudflare
- Risk: the Free plan allows 10 ms of CPU per request, and Cloudflare's limits page says SSR typically uses 10 to 20 ms. Prerender every page that can be prerendered, since static assets are free and unlimited, and keep Workers for MCP and the few dynamic routes. Paid starts at 5 USD a month.
