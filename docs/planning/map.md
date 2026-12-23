# Public launch of Boarding Score

Label: wayfinder:map

## Destination

A spec, agreed with Fadl, that a build session can execute without open product, stack, data or launch decisions. No app code before that, except throwaway design prototypes.

## Notes

- Skills: grilling, domain-modeling, research, prototype, to-spec.
- Check the current official docs of each tool when using it (for example https://nuxt.com/llms-full.txt and https://nitro.build/llms-full.txt).
- The source kit lives outside this repository and is read-only. It contains personal details in several files, so nothing is copied from it without sanitising.
- Never invent numbers. A `null` value renders as "Not confirmed".

## Decisions so far

- [Destination and project location](issues/01-destination-and-location.md): spec first; this folder is its own git repository.
- [Repository visibility](issues/02-repository-visibility.md): public GitHub repository, created once the name is settled.
- [Audience and languages](issues/03-audience-and-languages.md): any skilled worker, tech occupation content first; English default, Arabic with full RTL.
- [Calculator completeness](issues/04-calculator-completeness.md): every official factor and program eligibility before launch.
- [Base stack](issues/05-base-stack.md): Nuxt 4, Nuxt UI, TypeScript, Tailwind v4, `motion-v`, Vitest; Cloudflare preferred.
- [Name](issues/06-name-and-domain.md): Boarding Score; trademark check still needed.
- [V1 scope](issues/07-v1-scope.md): calculators, eligibility, comparison, timeline, fees, AI explainer, DV lottery status; living costs later.
- [Locale URLs](issues/08-locale-urls.md): `/` and `/ar`, no forced redirect.
- [AI explainer budget](issues/09-ai-budget.md): zero cost to the site; users bring their own key.
- [Hosting plan](issues/10-hosting-plan.md): Cloudflare Workers Free until a measured need.
- [MCP and WebMCP](issues/11-mcp-and-webmcp.md): read and calculate MCP tools in v1; WebMCP later.
- [Accounts and keys](issues/17-ai-key-storage.md): no accounts; the visitor's key stays in the browser.
- [AI access](issues/16-ai-access.md): code-written explanation, prompt to copy and MCP, own key, browser model.
- [Content and data updates](issues/12-data-refresh.md): JSON for rules, Markdown for guides, two agents and a human review.
- [Visual direction](issues/13-visual-direction.md): live instrument panel with a boarding pass result.
- [Licence](issues/19-licence.md): MIT code, CC BY 4.0 data.
- [Analytics and reports](issues/20-analytics-and-reports.md): no page scripts; wrong numbers go to GitHub issues.

Open tickets are the files in `issues/` with `Status: open`.

## Not yet specified

- SEO launch pages and Open Graph images, settled in the spec.
- Accessibility and performance targets, settled in the spec.

## Out of scope

- [Covering running costs](issues/18-running-costs.md): deferred until after launch.
- [AI model](issues/14-ai-model.md): the site no longer runs its own model.
