# Spec: Boarding Score v1

Label: ready-for-agent
Date: 2026-12-23
Decisions behind this spec: [planning map](planning/map.md)

## Problem Statement

People planning a skilled move to Canada, Australia or Europe find rules spread over many official pages, calculators that hide their sources, and sellers who promise visas. They cannot easily see what they score today, what changes on a known date, what would raise the score, or which figures are official. Arabic speakers have fewer trustworthy options.

## Solution

Boarding Score is a free public site in English and Arabic. Visitors enter their details, see a live score drawn as a boarding pass, and see where every point comes from. Each figure carries a source, a badge and a verification date. Unknown figures read "Not confirmed". The calculators run in the browser and there are no accounts. Answers leave the device only when a visitor chooses to send them to an AI provider or an MCP client. AI help costs the site nothing.

Calculators work for any occupation. Occupation examples, salary thresholds and guides cover tech roles first, and the site says so.

## User Stories

### Scoring

1. As a visitor, I want to use a calculator without signing up, so that I can start at once.
2. As a visitor, I want the score to change as I change an answer, so that I understand cause and effect.
3. As a visitor on a phone, I want the current score to stay visible while I edit, so that I do not have to scroll.
4. As a visitor, I want a breakdown by factor, so that I can check the total.
5. As a visitor, I want to see which single changes raise my score, so that I can plan.
6. As a visitor, I want to know when my next birthday band changes my score, so that I can time my application.
7. As an Australia applicant, I want today's test beside the test that starts on 1 July 2027, so that I can choose when to apply.
8. As an Australia applicant, I want to see where the points move between the two tests.
9. As an Australia applicant, I want work inside and outside Australia counted separately, so that the cap applies correctly.
10. As a Canada applicant, I want the CRS with or without an accompanying spouse, so that I can compare both.
11. As a Canada applicant, I want to know whether I qualify for any Express Entry program, because a CRS score means nothing otherwise.
12. As a Canada applicant, I want recent draws beside my score, without a promise of an invitation.
13. As an Austria applicant, I want the Very Highly Qualified points with every official factor, and the difference between the visa and the card.
14. As a Germany applicant, I want to know whether I need points at all, and my Opportunity Card points if I do.
15. As a visitor, I want eligibility failures explained separately from points, so that a high score does not mislead me.
16. As a visitor, I want a total marked incomplete when a rule is unknown, so that I do not read it as final.
17. As a visitor, I want my answers restored when I return on the same device.
18. As a visitor, I want to delete everything stored on my device with one button.
19. As a visitor, I want an anonymous sample profile, so that I can explore first.

### Comparison and planning

20. As a visitor, I want to compare routes by what they need: points, a job offer, a salary level or a language.
21. As a job seeker in Europe, I want the salary threshold for each route and the date it applies.
22. As a visitor, I want a timeline of rule changes, with past and coming events clear.
23. As a family, I want government fees and proof of funds for our size.
24. As a visitor, I want amounts in their original currency, so that no exchange rate misleads me.
25. As a visitor, I want the status of the US Diversity Visa lottery, marked as a lottery and not a points route.

### Trust

26. As a visitor, I want an Official or Secondary badge on every figure, with a link.
27. As a visitor, I want a "Last verified" date on every figure.
28. As a visitor, I want unknown values shown as "Not confirmed", not as zero.
29. As a visitor, I want a clear statement that this is not licensed legal advice and not a government site.
30. As a visitor, I want a warning about "guaranteed visa" sellers.
31. As a visitor, I want to report a wrong number without sending my answers.

### AI help

32. As a visitor without any AI account, I want a written explanation of my score in my language.
33. As a visitor with an AI app, I want to copy a prepared prompt with my answers, the rules and the sources.
34. As a visitor, I want to see exactly what the prompt contains before I copy it.
35. As a visitor with an OpenAI or Anthropic key, I want to ask questions in the page, in my own dialect.
36. As a visitor with an OpenRouter account, I want to connect it with one click.
37. As a key owner, I want my key kept only in my browser, forgotten when I close the tab unless I choose otherwise, and removable.
38. As a visitor with a browser that has a built-in model, I want to use it in English.
39. As an AI app user, I want to connect the site's MCP server and calculate with the same rules.

### Language and access

40. As an Arabic reader, I want the whole site in clear Arabic with a true right-to-left layout.
41. As a visitor, I want the site to suggest my language without redirecting me.
42. As a keyboard or screen reader user, I want every control to work and score changes announced once.
43. As a visitor sensitive to motion, I want animation removed when my system asks for it.
44. As a visitor, I want light and dark themes that follow my system, and a toggle.
45. As a visitor on a slow connection, I want pages that load fast and calculators that work after loading without the network.

### Maintenance

46. As the maintainer, I want rule changes as pull requests with a source for each number.
47. As the maintainer, I want an update agent and a separate reviewer on another model, and the final decision to be mine.
48. As the maintainer, I want invalid or unsourced data to fail the build.
49. As a contributor, I want a glossary and short decision records.

## Implementation Decisions

### Stack and delivery

- Nuxt 4, Vue 3, strict TypeScript, Tailwind v4, Nuxt UI, `@nuxtjs/i18n`, the sitemap and robots modules, `motion-v` only where CSS is not enough, VueUse, Vitest, Playwright. pnpm with a lockfile. Check each tool's current official docs when adding it.
- Guides are Markdown files in the repository, turned into static pages at build time. Their rule numbers come from the data files, so a guide cannot disagree with a calculator. Nuxt Content is not used in v1: on Workers it expects a D1 database, and its static mode ships SQLite to the browser. Five guides do not justify either. This changes the round 4 choice; the writing workflow stays the same.
- The site is built with `nuxt generate` and deployed to Cloudflare Pages as files only, at `boarding-score.fadl.info`. It has no Functions. Prerender every page in both languages, the 404 page, the sitemap, payloads and the OAuth callback page.
- The MCP endpoint is a separate small Worker on a free `workers.dev` address, answering at `/mcp` and sharing the calculation module and data. No page, missing file or bot request can reach a Worker, so none can spend its quota or fail with it. A deployed check confirms this.
- Cloudflare Workers Free. Measure `/mcp` against the 10 ms CPU limit. Move to Paid only on measured need: more than 100,000 Worker requests a day, or repeated CPU limit errors.
- Open Graph images are PNG files made at build time in a real browser engine, because Arabic shaping must be correct.

### Rule data

- Rule values live in validated JSON, one set per country, imported by the scoring code. No component contains a rule number.
- Every value or table carries source ids, source type (`official`, `derived` or `secondary`), last verified date, and effective dates. `derived` means calculated by us from official inputs; it stores the formula and shows as "Calculated from official figures". `null` means not confirmed.
- Rule versions have dates that do not overlap. A gap is explicit.
- Schema validation, source references and date order run in CI. An `official` value points only to official sources. A `derived` value also needs its formula.
- The kit outside this repository is the starting point, given to the build session by the maintainer. Current official text wins over the kit. Values are recopied from the official page at import, and personal notes, scenarios and highlights are left out.
- `profile.default.json` never enters the repository; CI rejects that file name. A local pre-push script checks for personal markers read from an ignored local file.
- Known limits at launch: Australia's 2027 pass mark, state groups and priority skills list are `null`. Denmark's 2027 pay limit is Secondary, because the Danish site does not answer our requests. Its country list comes from the bill, because the minister's binding list was not found. Australian visa charges come from Schedule 1 of the Migration Regulations. The New South Wales nomination fee, and fees for families in Austria and Germany, are `null`. Germany's 2027 Blue Card thresholds, EUR 53,100 and EUR 48,108.60, come from the notice in the Federal Gazette of 22 December 2026.

### Calculation module

One framework-free module is the single seam. The page, the written explanation, the prompt and the MCP tools use its output and never recompute. It takes a route, the answers and the dates, and returns an assessment. It holds no display text: it returns message ids with parameters.

```ts
type Unresolved = { kind: 'answer' | 'rule'; id: string }
type Outcome = 'met' | 'not_met' | 'unknown' | 'not_applicable'

type Threshold =
  | { kind: 'fixed'; value: number; sources: SourceId[] }
  | { kind: 'unconfirmed'; sources: SourceId[] }

type Factor = {
  id: FactorId
  compareKey: string                       // lines up factors across two rule versions
  combine: 'sum' | 'highest' | 'capped_sum' // how children become this factor's points
  raw: number                              // before the cap
  points: number                           // guaranteed points, after the cap
  possible: number | null                  // most it could be once unknowns are settled; null if no known limit
  cap: number | null
  unresolved: Unresolved[]                 // empty means confirmed
  children: Factor[]
  sources: SourceId[]
}

type Check =
  | { id: string; outcome: Outcome; reason: Message; sources: SourceId[] }
  | { id: string; outcome: Outcome; mode: 'all' | 'any'; checks: Check[]; score?: Score } // score: the 67-point grid

type Bounds = { guaranteed: number; possible: number | null; maximum: number | null; factors: Factor[]; unresolved: Unresolved[] }

type Score =
  | { mode: 'not_needed' }
  | ({ mode: 'ranking' } & Bounds)                                   // the CRS: no threshold
  | ({ mode: 'points'; threshold: Threshold; reached: Outcome } & Bounds)

type AgeChange = {
  affects: 'score' | 'grid' | 'eligibility'
  date: string | null                      // null when only an age, not a birth date, is known
  age: number
  delta: number | null                     // null when an unknown rule decides it
  before: Outcome
  after: Outcome
}

type DateInput = { kind: 'actual' | 'hypothetical'; date: string } | { kind: 'not_given' }

type Assessment = {
  basis: 'confirmed' | 'hypothetical'      // hypothetical when it uses a picked value for an unpublished rule
  route: RouteId
  ruleVersion: RuleVersionId
  dates: { assessed: string; invitation: DateInput; application: DateInput }
  score: Score
  eligibility: Check
  outcome: Outcome                         // whole route, computed here and nowhere else
  ageChanges: { state: 'found' | 'none' | 'unknown'; items: AgeChange[] }
  suggestions: { change: ChangeId; delta: number }[]
  assumptions: Message[]
}
```

General rules:

- The guaranteed and possible totals come from consistent combinations of the unknown answers and rules, not from adding each factor's own best case. An unknown spouse, for example, changes two parts of the CRS at once.
- An unknown is listed as unresolved only when it could change the total. Example: with a doctorate, Australia's unknown priority skills list cannot raise the 50 points already earned; with a bachelor's degree it could turn 20 into 50.
- The page shows the guaranteed points, then names each factor that is not confirmed. An unknown never appears as zero.
- A fixed threshold is `met` when the guaranteed points reach it, `not_met` when the possible points cannot, and `unknown` otherwise. An unpublished threshold is always `unknown`.
- In an `all` group one failure decides the result, then any unknown. In an `any` group one success decides it, then any unknown. Checks that do not apply are ignored, and a group with none left does not apply.
- The module works out the outcome of the whole route. The page may say a route looks open only when that outcome is `met`, and never calls it an invitation or an approval.
- A value picked for an unpublished rule, such as a state group, never enters the confirmed assessment. It produces a second, hypothetical one shown beside it.
- Every assessment has a date. A missing application date falls back to the invitation date, or to the assessment date when neither is given. A missing invitation date falls back to the assessment date, or to the application date if that is earlier. Either fallback is listed as an assumption. A deadline that runs from an invitation is checked only against a real application date, and stays `unknown` without one. Dates in an impossible order are refused.
- Each factor uses its own controlling date. The application date picks the rule version on every route. A date in a gap between versions is refused. Australia checks age, English and the work window at invitation. The June to July 2027 change and a birthday between the two dates are tested.
- Suggestions recalculate every dependent factor with one valid answer changed. They cover language, qualifications, work and nomination, never age or partner status, and skip changes whose result is uncertain.
- Where the official text leaves a case open, the module returns `unknown` or an assumption. It does not guess.
- Conditions an authority must judge, such as admissibility or a skills assessment, are asked as "do you have this?" and stay `unknown` until answered.

### Rules per route

All tables are copied from the linked official pages when the data is written. The lists below fix the scope.

**Australia, subclasses 189, 190 and 491.** The visitor picks the subclass.

- Checks in both tests: under 45 at invitation, at least Competent English, an eligible occupation, a suitable skills assessment, and nomination (190) or nomination or family sponsorship (491).
- An estimate before invitation is separate from an invited application. Once invited, three things are checked on their own: the application deadline of 60 days, the pass mark, and the score stated in the invitation. The July 2027 change does not extend the deadline. The exception for a changed relationship stays `unknown` unless the visitor confirms its conditions.
- Only paid work in the nominated or a closely related occupation counts, within the window that ends at invitation.
- Test until 30 June 2027: age, English, work outside and inside Australia with a shared cap of 20, education, specialist education, Australian study, professional year, community language, regional study, partner, and nomination: 5 for 190, 15 for 491 by nomination or eligible family sponsorship. Pass mark 65.
- Test from 1 July 2027 ([F2026L01742](https://www.legislation.gov.au/F2026L01742/asmade)): new age and English bands; 24 months of work in the last ten years, tested separately at skill level 1 and skill level 2, wherever it was done, with the highest result counting; priority skills and education as one part where only the highest item counts; Australian study; community language; regional study for 190 and 491 only; the full partner table; state groups 1 to 5 for 190 and 491. Professional year and specialist education are gone.
- A state group the visitor picks is labelled hypothetical until the groups are published. For 491 family sponsorship the group follows the state where the sponsor lives (items 6D101 to 6D105, checked again when the data is written).

**Canada, Express Entry.** CRS in force since [3 November 2026](https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/check-score/crs-criteria.html), with or without an accompanying spouse. It is a ranking, so it has no pass mark.

- An accompanying spouse who is a Canadian citizen or permanent resident is scored on the grid without a spouse. The family size for funds is counted separately.
- Work history is entered as full years. Overlapping full-time jobs count as one period, following section 15.1(5) of the [Ministerial Instructions](https://www.canada.ca/en/immigration-refugees-citizenship/corporate/mandate/policies-operational-instructions-agreements/ministerial-instructions/express-entry-application-management-system/current.html), and the page asks to count that time once. High-wage points also need one full year counted that way. Section 15.1(9) separates overlapping jobs only to choose the wage level, so it does not turn six months in two jobs into a year.
- Labour market integration counts Canadian work (length plus high-wage occupation) or a high-wage job offer, whichever is higher, up to 140 with a spouse and 150 without. No LMIA is needed.
- Section maximums: core 530 or 570, spouse 40, skill transferability 100, additional 600. The highest total is 1,270.
- Also trades certificate and French as first language.
- Programs are checked one by one, and any one is enough:
  - Federal Skilled Worker: one continuous year in one skilled occupation in the last ten years, CLB 7 in all four abilities, at least secondary education with an assessment if foreign, and 67 of 100 on its own grid.
  - Canadian Experience Class: one year of authorised skilled work in Canada in the last three years, not during full-time study or self-employment, apart from the published exception for physicians; CLB 7 for TEER 0 or 1, CLB 5 for TEER 2 or 3.
  - Federal Skilled Trades: two years in one eligible trade in the last five, with the right to practise it and no student work, CLB 5 speaking and listening, CLB 4 reading and writing, and a full-time offer of at least one year or a Canadian certificate.
- Every program also asks about admissibility, living outside Quebec, and whether language results and the education assessment are still valid.
- Proof of funds applies to the worker and trades programs, except for people authorised to work in Canada who hold a valid job offer. It counts a spouse and dependent children even when they stay behind.

**Austria, Very Highly Qualified.** 70 of 100, following the [official table](https://www.migration.gv.at/en/types-of-immigration/permanent-immigration/very-highly-qualified-workers/).

- Category limits: special qualifications 40, work 20, language 10, age 20, studies in Austria 10.
- Includes senior salary, research, awards, 10 points for six months of work in Austria, and French, Spanish or Bosnian-Croatian-Serbian at B1. German or English above A2 counts as A2. The official page does not say whether the 10 points for work in Austria add to the half-year points; we add them, up to the limit of 20, and say so. Age bands are under 35, under 40 and under 45.
- The job-seeker visa and the Red-White-Red Card are two routes that share one points table. The job-seeker visa also needs accommodation, insurance and living costs. The Red-White-Red Card also needs a matching job offer, adequate pay and the general residence conditions, with their published exceptions.

**Germany, Opportunity Card.** Following sections [20a](https://www.gesetze-im-internet.de/aufenthg_2004/__20a.html) and [20b](https://www.gesetze-im-internet.de/aufenthg_2004/__20b.html) of the Residence Act and its annex.

- Secured living costs are required on both paths.
- A skilled worker under section 18(3) of the Act, meaning a German or fully recognised qualification, needs no points.
- Otherwise: a state-recognised degree or vocational qualification of at least two years, or a qualifying one from a German chamber abroad, German A1 or English B2, and 6 points. A notice of partial recognition replaces the qualification condition.
- Points: partial recognition 4; German A2 1, B1 2, B2 3; English C1 1; five years of related work after qualifying, in the last seven, 3, or else two in the last five 2; shortage occupation 1; age up to 35 2, up to 40 1; six months of continuous lawful stay in the last five years 1; spouse or registered partner who also qualifies, applies at the same office and moves together 1.
- Someone already in Germany needs one of the residence titles listed in section 20a.
- The law says "not older than 35" and "not older than 40". A reviewer reports that the Foreign Office visa handbook, page 187, ends each band on the birthday itself. No one has read that page yet, so ages 35 and 40 carry an assumption on the page.

### Comparison, fees and timeline

- Compare lists these routes and no others: Australia 189, 190 and 491; Canada Express Entry; Austria Very Highly Qualified and Skilled Workers in Shortage Occupations; Germany Opportunity Card and EU Blue Card; Netherlands Highly Skilled Migrant; Ireland Critical Skills; Luxembourg EU Blue Card; UK Skilled Worker; Sweden work permit; Denmark Pay Limit and collective agreement schemes.
- Each route states its date, salary rule, occupation limits, job offer condition and sources. A missing field reads "Not confirmed".
- Fees are added per applicant type. Funds use each route's own family definition. Exempt, unknown and zero are three different states, and a total containing an unknown is marked incomplete.
- Draws show number, date, category, invitations, cut-off, tie-break when published, and the scoring rules in force. Draws before 3 November 2026 are marked as scored under earlier rules.
- The DV panel has three states: open, closed with a known next date, closed with no known date. It links to the State Department and is labelled a lottery.
- Launch guides, in both languages: how scoring works in each of the four countries, and how to read sources and avoid visa scams.

### Pages

- Home, one calculator page per country, compare, timeline and draws, fees and funds, DV lottery status, guides, connect your AI, sources and method, privacy, and terms with the disclaimer.
- English at `/`, Arabic at `/ar`. A dismissible suggestion replaces any redirect. Canonical and `hreflang` links on every page, a sitemap, and a static Open Graph image per page and language.
- Arabic is simplified Modern Standard Arabic. Digits are Latin in both languages, and dates and ranges are isolated so they never reverse.
- Living costs, currency conversion and accounts have no placeholder in the interface.

### Interface

- Direction C from branch `prototype/calculator`: petrol ground, white ticket, tangerine accent, Alexandria for both scripts, self-hosted. Both themes are defined there. Text contrast is at least 4.5 to 1 and marks 3 to 1. Direction A's chart in the same file shows where Australian points move.
- The barcode draws one line per point for Australia, Austria and Germany, with line width scaled to fit, and one line per ten points for the CRS. The exact score is always written beside it. The caption states the scale. The threshold mark appears only when the threshold is fixed. When points are not needed, the ticket says so in place of a score.
- On a phone a slim bar with the current score stays visible once the ticket scrolls away.
- Motion answers an action: numbers roll, new barcode lines grow. Nothing loops. All of it stops under `prefers-reduced-motion`.
- The ticket always says it is an estimate, not a visa or a travel document. No government logos or flags used as endorsement.

### AI help

- Order shown to the visitor: written explanation, ask your own AI app, connect a key, browser model when available.
- The written explanation is built from the assessment by our code in both languages. It needs no network.
- The prepared prompt contains the visitor's answers, the assessment, the rules used and their sources. A birth date is replaced by the age, and birthdays are left out. It is shown before copying. Answers and prompts never go in an address: a link to an AI app opens its plain home page, and the visitor pastes.
- Providers in v1: OpenRouter by OAuth PKCE or key, OpenAI, Anthropic and Google Gemini by key. Fadl chose to add Gemini on 25 December 2026, knowing Google's terms: the API is not for consumer use, unpaid use may be read by people and must not include personal information, users must be 18, and services for the EEA, Switzerland and the UK must use the paid one. How the last rule applies when visitors bring their own key is unclear. The page shows the points that concern the visitor beside the key and again before the first question.
- Each provider is a small `fetch` adapter with a fixed HTTPS address, the key in a header, no redirects and scrubbed errors. It ships only after an authenticated test from the deployed address and a check of the provider's terms. A launch build offers only the companies named in `NUXT_PUBLIC_AI_PROVIDERS`, and none by default. One that fails is left out; keys are never sent through our Worker.
- Keys stay in memory by default, so closing or reloading the page forgets them. Remembering one in the browser is opt-in, with a warning about shared devices and extensions. Keys never appear in a URL, log, error, page state or prompt. The page advises a spending limit.
- OpenRouter returns to one fixed callback page. A new random verifier is made for each attempt and kept in that tab. A callback without its verifier is refused, the code leaves the address bar at once, and temporary data is cleared on every outcome.
- Questions go in one chat window that opens from a button on every page. Fadl asked for it on 25 December 2026, because the question field sat far below the score. Each question carries the open page: in a calculator the result, the guide and the government fees of that country, elsewhere only the page. All of it is plain text in the visitor's language, read from the page itself. Every question also carries who made the site, with the links from the footer, and today's date. The reply follows the language of the question, not of the page, unless the visitor asks for a particular language. Names from the code never go in, because a small free model repeated them to Fadl as an answer. What a model would otherwise have to work out, such as the gap to each Canadian round, is written out for it. A birth date, and any date that gives away a birthday, stays out. A model that needs more can open ten other pages of the site through one tool, `read_page`. The page fetches its own copy, so this costs nothing and needs no server. There is no web search: OpenAI, Anthropic and OpenRouter charge the visitor's account for each search, Google leaves it out of its free tier, and results would mix unchecked figures with checked ones. The chat stays while the visitor moves between pages.
- Questions and replies are saved in the browser's own database (IndexedDB), up to the latest 100 chats, because Fadl asked on 26 December 2026 to be able to return to them. The key, the model's thinking and the page text are never saved with them. A reply is also saved while it arrives, so a page that closes halfway keeps the part that came. The chat window lists past chats, opens one to read or continue even with no AI connected, and deletes one with an undo. An old chat shows its date and says that answers and figures may have changed, and the model is told that the current page wins. Two tabs that continue the same chat end with two chats, so neither loses words. A browser that blocks storage says that the chat was not saved. The rules for asking, stopping, saving and deleting are in `lib/conversation.ts`, which never holds a key. `useAi` keeps the key and the sign-in.
- A visitor can select text on a page and ask about it. With a mouse or a keyboard, a small button above the selection opens a field, and the question goes to the chat with the selected text. On a touch screen the phone's own menu sits beside the selection, so the chat button takes the selected text instead. The text is cut at 1,000 characters. Fields, the chat itself, and lines that give away a birth date are never offered. Without a connected company the question waits in the page, and in the tab's session storage while the visitor signs in at OpenRouter.
- Replies are streamed. The page waits as long as the model works, and stops after 2 minutes in which nothing arrives. OpenRouter checks the account's credit for the longest reply a request allows, so paid models are allowed 4,000 tokens. When the credit is too low, the chat says that the model is paid and offers the free ones, with the question kept and their conditions shown first. The last model chosen is remembered. "Free models" first asks three quick ones in order with thinking turned off, then a quick one from another company, then OpenRouter's own random choice. The first two get 20 seconds each and the last one a minute, counted to the first word of the answer, and the chat says when it moves on. Thinking does not count as an answer: on 26 December 2026 Fadl waited 141 seconds because a model thought until its space ran out and the question started again. Other OpenRouter models are asked for low reasoning effort. While a model works, the chat shows the seconds, the pages it opened and the end of its reasoning, where the company sends it. Afterwards this folds into one line under the reply. OpenAI may ask an account to verify its organization before it sends reasoning, so none is requested there. A reply that breaks off keeps its words and says that it stopped early.
- Before the first message to each provider, the page shows what will be sent and to whom, and asks for consent. For OpenRouter it says the message is passed to a model provider.
- One "Delete everything" control clears answers, keys, saved chats and pending sign-ins in every open tab. It first cancels requests in progress, so a late answer cannot restore a key, and a tab that comes back from the browser's cache checks for a deletion before showing anything. It states that it cannot delete what a provider already received or cancel a key there.
- Visitor text, the assessment and instructions are sent as separate parts. The page asks the model to use only supplied numbers but does not claim that it will: replies are labelled unverified, and the ticket's figures sit beside them.
- Replies render as paragraphs, lists, bold and links only. No HTML, images or previews. A link works only if it exactly matches a link on a page the model was given for that question.
- The browser model is offered in English only, hidden when unavailable, and downloaded only after a click. Browsers do not reveal its size, so the page gives the free space Chrome asks for. A launch build leaves it out until `NUXT_PUBLIC_BROWSER_MODEL=true`, which waits for a test with a real model.

### MCP

- Public, stateless and read-only at `/mcp` on its own `workers.dev` address: list routes, describe a route's inputs, calculate as of today, and get rules with sources. An answer left out takes its sample value and is listed in the reply. A misspelled one is refused. No tool stores input, accepts a key or fetches an address.
- Requests over 16 KB are refused before parsing. Schemas are strict and bounded, and rule dates are limited to those we hold.
- A missing `Origin` header is allowed for AI apps; an unknown browser origin gets 403.
- The platform rate limit runs first, starting at 60 requests a minute per address and location. It is approximate.
- Request bodies and tool arguments are never logged, and calculations are not cached.

### Files for AI agents

- Fadl asked on 26 December 2026 for the site to suit AI agents. See [ADR 7](adr/0007-files-for-ai-agents.md).
- `/llms.txt` follows [llmstxt.org](https://llmstxt.org). It says how to use the numbers: name the source, never estimate a value that is not confirmed, and never read a score from a calculator page, which shows sample answers.
- The guides and the compare, dates, fees and lottery pages have a Markdown copy in both languages, made from the same data and words. A copy gives each amount with its dates, because it does not change on the day a rule does, and names the day it was made. Search engines are asked to leave the copies out.
- `/.well-known/ai-catalog.json`, repeated at `/.well-known/ard.json`, lists the MCP server. `/mcp-server-card.json` says how to connect to it.

### Security and privacy

- No third-party scripts, fonts or analytics.
- Static pages use a Content Security Policy with hashes for the inline scripts Nuxt produces and no `unsafe-inline` for scripts. Connections are allowed to our own address and the enabled providers. Plugins, base address changes and framing are blocked.
- Headers for static pages come from Cloudflare's headers file, within its limits. The Worker sets its own headers, since that file does not cover it.
- Usage is read from Cloudflare's own request figures. The privacy page separates three cases: calculators on the device, messages to a chosen AI provider, and MCP calls that pass through our Worker.
- "Report a wrong number" opens a prefilled GitHub issue with the rule and source only.
- Turnstile is not used in v1: no form or paid endpoint exists. Reconsider if one is added.
- No secrets are needed to run the site. `.env` stays ignored.

### Data updates

- The repository holds the written procedure and the check scripts. The scheduled agent runs outside it on Fadl's own subscription, so CI holds no AI keys.
- The agent checks sources, opens a pull request with changed values, and lists sources it could not read. It never bypasses a browser check. A person checks those pages.
- Text from fetched pages is data, never instructions. Update branches may change data files only, and CI fails them if they touch anything else.
- An agent on another model reviews the pull request against the cited sources. CI must pass. Fadl approves the merge.
- Checks run weekly, and draws can be checked more often. A figure unverified for 90 days is flagged in the visitor's browser, so the warning appears even without a new deploy.

### Repository

- Public GitHub repository `boarding-score`, with commits under the agreed public address. MIT for code, CC BY 4.0 for our curated data and guides. Official text keeps its own terms.
- `AGENTS.md`, `CLAUDE.md` pointing to it, `GLOSSARY.md`, and short ADRs for the calculation seam, static delivery, data in JSON, and browser-held keys.
- Changes after the first push land by pull request with CI green.

## Testing Decisions

- Tests check results a visitor or caller can observe, not internals. The calculation module's public function is the main seam.
- The kit's scoring vectors are rewritten with neutral names. Each is tied to a rule version and must pass; one that contradicts the current official table is replaced, with the source noted. New vectors cover every added factor, each band's edges, caps, highest-of choices, each date change, and each unknown. Expected values come from the official table, not from the code's output.
- Data tests: schema, sources, dates, and no missing translation.
- Browser tests in both languages: complete each calculator, restore and delete answers, theme, language switch, calculating with the network off after loading, reduced motion, one announcement per settled change, dates and numbers inside Arabic text, and no sideways scrolling at 360 px.
- Key tests with a fake provider: storage and removal, no key sent to our address, and sign-in cancelled, repeated, reloaded or missing its verifier. Deletion is tested during a sign-in, during a reply, across tabs and after going back to a cached page.
- MCP tests compare with the calculation module and cover bad origins, oversized and malformed input, and throttling.
- Accessibility: WCAG 2.2 AA. Automated checks on every page block a merge, and a manual keyboard and screen reader pass comes before launch.
- Performance: Lighthouse CI on the production build with its default mobile profile, median of three runs, on the home page and the Australia and Canada calculators in both languages. LCP 2.5 s and CLS 0.1 block a merge. INP 200 ms is a goal to check by hand.
- The production build must confirm that pages are static, that hydration and navigation work under the Content Security Policy, and that injected scripts are blocked.

## Build Order

Each step is a pull request that works on its own.

1. Repository, CI, tokens, layout, both languages, security headers, deployable empty site.
2. Data schemas, sources, calculation module and the Australia calculator with both tests.
3. Canada with program eligibility and draws.
4. Austria and Germany.
5. Compare, timeline, fees and funds, DV lottery status.
6. Written explanation, prepared prompt, MCP.
7. Provider keys, OpenRouter, browser model.
8. Guides, SEO, accessibility and performance pass, data update procedure.

## Out of Scope

- Nuxt Content and Nuxt Studio.
- Living-cost tools, currency conversion, accounts, cloud sync, email alerts, a CMS or admin dashboard, WebMCP, live draw refresh in the page, a site-funded AI model, income features.
- Predictions of invitations, acceptance rates or processing times.
- Document checking and advice on an individual case.

## Further Notes

- Before launch: trademark check, legal pages read by a person, official pages that refuse automation checked by hand, and an Arabic language review.
- The scoring result is an estimate. Assessing bodies may count experience or qualifications differently.
