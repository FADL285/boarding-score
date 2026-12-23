# Data refresh

Label: wayfinder:grilling
Status: closed
Blocked by: none

## Question

Who refreshes the data, how often, and what is automated?

## Notes

Fadl wants one agent to update the data and a second agent on another model to check it, then reviews the result. Open: pull requests as the review surface, or an admin dashboard with an MCP server.

## Answer (2026-12-23)

- Rule numbers live in typed JSON files with schema validation, imported directly by the scoring code. Git is the history and a pull request is the review.
- Articles and guides use Nuxt Content. On Workers it needs a D1 binding unless the pages are fully prerendered; confirm during the build.
- Nuxt Studio is an optional editor for articles later. It commits directly and does not open pull requests yet, so it must not edit rule numbers.
- No separate CMS or admin dashboard in v1.

Fadl agreed to all of this in round 4. One agent opens the pull request, an agent on another model checks it, Fadl approves.

## Change after review (2026-12-23)

Two reviewers found that Nuxt Content on Workers expects a D1 database, or ships SQLite to the browser in static mode. V1 guides are plain Markdown built into static pages. The JSON and pull request workflow is unchanged.
