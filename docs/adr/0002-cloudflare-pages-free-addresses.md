# 2. Cloudflare Pages on free addresses

Date: 2026-12-24. Status: accepted. The site's address is replaced by [ADR 5](0005-own-subdomain.md). Changes where [ADR 1](0001-static-site-separate-mcp-worker.md) hosts its two parts.

No domain will be bought. The site goes to Cloudflare Pages at `boarding-score.pages.dev`, if that name is still free when the project is created. The MCP server stays a separate Worker, at `boarding-score-mcp.<account>.workers.dev/mcp`.

Cloudflare recommends Workers for new static sites. Pages gives a shorter free address that does not contain the account's name, and serves the same files, headers and 404 pages.

The MCP server is not a Pages Function because its rate limit binding is not in the list of bindings Pages offers.

Costs:

- Cloudflare checks every request to a `workers.dev` address and refuses some default library names, such as Python's `urllib`, with error 1010. This cannot be turned off there. An MCP client has to send its own name.
- Cloudflare advises against `workers.dev` for services a business depends on.
- Moving to another address later loses search ranking, unless the old address redirects.
