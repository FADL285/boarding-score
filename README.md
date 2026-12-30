# <img src="public/favicon.svg" alt="" width="32" height="32"> Boarding Score

Immigration points calculators for Australia, Canada, Austria and Germany, in English and Arabic. Your result is drawn as a boarding pass whose barcode has a line for each point.

**Open the site: <https://boarding-score.fadl.info>** ([Arabic](https://boarding-score.fadl.info/ar))

## What is on the site

- Four calculators. Each result shows where every point comes from and what could raise the score, with a written explanation you can copy into your own AI app.
- A [comparison](https://boarding-score.fadl.info/compare) of work routes, including other European countries.
- [Dates](https://boarding-score.fadl.info/dates) when rules change, and [government fees](https://boarding-score.fadl.info/fees) with the savings each route asks for.
- The current status of the [US Diversity Visa lottery](https://boarding-score.fadl.info/dv) and who can enter.
- [Guides](https://boarding-score.fadl.info/guides) to the documents, the steps and common scams.

You can also connect your own OpenRouter account and ask about your result or the open page in a chat window; the key stays in your browser. OpenAI, Anthropic and Google Gemini are built too, and stay off on the public site until each is tested with a real key. The [spec](docs/spec.md) describes the first version.

> Boarding Score is not a government site and does not give licensed immigration advice. Nobody can sell you a guaranteed visa.

## How it treats numbers

- Every rule value has a source, a label saying whether that source is official, and the date it was last checked.
- A value without a verified source shows "Not confirmed". It never counts as zero.
- Scores are calculated in your browser. The site has no accounts, ads or analytics scripts.

## Run it locally

You need Node.js 24.15 or later and pnpm.

```bash
pnpm install
pnpm dev
```

The site opens at `http://localhost:3000`, with Arabic at `/ar`.

| Command | What it does |
| --- | --- |
| `pnpm lint` | Check code style |
| `pnpm typecheck` | Check types |
| `pnpm test` | Run unit tests |
| `pnpm build` | Build the static site into `.output/public` |
| `pnpm preview` | Serve the build with Cloudflare Pages' local server |
| `pnpm test:e2e` | Test the build in a browser |
| `pnpm test:speed` | Measure six pages with Lighthouse |
| `pnpm data:due` | List the sources, oldest check first. See [updating the data](docs/data-updates.md) |

Run `pnpm build` before `pnpm preview` or `pnpm test:e2e`. The build draws a share image for each page in a real browser, so it needs a one-time `pnpm exec playwright install chromium-headless-shell`. To use an installed Chrome instead, put its path in `CHROME_PATH`. The speed test needs Chrome.

## MCP server

`mcp/` is a separate Cloudflare Worker that lets AI apps calculate with the same rules as the site. It has four read-only tools: `list_routes`, `describe_route`, `calculate` and `get_rules`. It stores and logs nothing.

```bash
pnpm exec wrangler dev --config mcp/wrangler.jsonc --port 8799
```

Then connect an MCP client to `http://localhost:8799/mcp`. `pnpm build:mcp` bundles it without deploying.

## For AI agents

The build also writes files that AI agents read:

- `/llms.txt` tells an agent what the site holds, how to use its numbers and where the MCP server is.
- Every guide, and the compare, dates, fees and lottery pages, have a Markdown copy at the same address with `.md` at the end.
- `/.well-known/ai-catalog.json` and `/.well-known/ard.json` are one document that lists the MCP server for [Agentic Resource Discovery](https://agenticresourcediscovery.org/spec/). It points to `/mcp-server-card.json`.

## Built with

It is built with Nuxt 4, Nuxt UI and Tailwind CSS, and deploys to Cloudflare Pages as static files.

## Deploy

The site is at `boarding-score.fadl.info`, set under Custom domains in the Pages project. A response header keeps the free `pages.dev` address out of search results. The MCP server uses a free `workers.dev` address.

Each merge to `main` publishes the site: when every check in [ci.yml](.github/workflows/ci.yml) passes, its `deploy` job builds the public version, sends it to Cloudflare Pages and waits until the public address serves it. The job needs two repository secrets, `CLOUDFLARE_API_TOKEN` (a token with only the Cloudflare Pages Edit permission) and `CLOUDFLARE_ACCOUNT_ID`. Without them it is skipped with a warning; add them, then re-run all jobs. To try a failed publish again, re-run the failed job.

The MCP server is not part of that job. Publish it by hand after a change to `mcp/`, `lib/` or `data/`:

```sh
pnpm exec wrangler deploy --config mcp/wrangler.jsonc
```

To publish the site by hand, run the lines below. The first creates the project once. It needs `--force`, because Wrangler otherwise sends new projects to Workers.

```sh
pnpm exec wrangler pages project create boarding-score --production-branch main --force
NUXT_SITE_INDEXABLE=true NUXT_PUBLIC_SITE_URL=https://boarding-score.fadl.info NUXT_PUBLIC_AI_PROVIDERS=openrouter pnpm build
pnpm exec wrangler pages deploy --branch main
```

Search engines stay out of any build that does not set `NUXT_SITE_INDEXABLE=true`.

## Contributing

If a number is wrong, [open an issue](https://github.com/FADL285/boarding-score/issues/new) with a link to the official page. Please leave out your own case details, because issues are public.

Read [AGENTS.md](AGENTS.md) for the project rules, [GLOSSARY.md](GLOSSARY.md) for the terms and [docs/adr](docs/adr) for past decisions. Changes go through a pull request.

## Licence

The code is under the [MIT licence](LICENSE). The curated data in `data/` and the guides in `content/` are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Text from official pages keeps its own terms.
